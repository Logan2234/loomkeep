import { ErrorCode, WORK_DOMAINS } from "@loomkeep/shared/catalog";
import { MAX_EQUIPPED_BADGES, RealtimeEvent } from "@loomkeep/shared/contracts";
import { XpReason } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import type { Prisma } from "@prisma/client";
import { AppException } from "../../common/app.exception";
import { sinceDaysAgo } from "../../common/date.util";
import { isUniqueViolation } from "../../common/prisma-error.util";
import { EventsGateway } from "../../events/events.gateway";
import { isGamificationEnabled } from "../../instance-settings/gamification.config";
import { instanceDomains } from "../../instance-settings/instance-domains";
import { isSocialEnabled } from "../../instance-settings/social.config";
import { forEachIsolated } from "../../jobs/for-each-isolated";
import { JOB_KEYS } from "../../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../../jobs/job-run.service";
import { PrismaService } from "../../prisma/prisma.service";
import { saveEquippedBadgeKeys } from "../../users/user.writer";
import { XpService } from "../xp.service";
import type {
  AchievementRarityResponseDto,
  AchievementResponseDto,
} from "./dto/achievement-response.dto";
import type { PendingAchievementResponseDto } from "./dto/pending-achievement-response.dto";
import { RARITY_ACTIVE_WINDOW_DAYS, toRarity } from "./rarity.util";
import {
  ACHIEVEMENT_LIST,
  ACHIEVEMENTS,
  type AchievementDefinition,
} from "./registry";
import type { AchievementContext } from "./types";

/**
 * Unlocks achievements — the engine behind the registry declared in
 * `registry.ts`. Achievements are permanent: once a `UserAchievement` row
 * exists, `evaluate()` never re-checks or removes it, unlike `XpService`'s
 * ledger. A trophy is not taken back when the underlying activity changes.
 */
const SWEEP_CONCURRENCY = 4;

@Injectable()
export class AchievementService {
  private readonly logger = new Logger(AchievementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly xp: XpService,
    private readonly jobRuns: JobRunService,
    private readonly events: EventsGateway,
  ) {}

  /**
   * Re-checks and unlocks achievements for `userId` — every definition in
   * the registry, or only `keys` when a caller already knows which ones a
   * just-credited XP reason can affect (see ACHIEVEMENT_KEYS_BY_XP_REASON).
   * No-ops entirely when gamification is off.
   */
  async evaluate(userId: string, keys?: string[]): Promise<void> {
    if (!isGamificationEnabled(this.config)) return;

    const socialEnabled = isSocialEnabled(this.config);
    const definitions = (
      keys
        ? keys
            .map((key) => ACHIEVEMENTS[key])
            .filter((d): d is AchievementDefinition => d !== undefined)
        : ACHIEVEMENT_LIST
    ).filter((d) => socialEnabled || !d.socialGated);

    if (definitions.length === 0) return;

    // One lookup for the whole batch, not one per candidate. Marking an
    // episode watched re-evaluates 18 achievements; asking the database
    // "is this one already unlocked?" 18 times in a row, then running each
    // check() sequentially, is what made that request take about a second.
    const unlockedRows = await this.prisma.userAchievement.findMany({
      where: { userId, key: { in: definitions.map((d) => d.key) } },
      select: { key: true },
    });
    const unlocked = new Set(unlockedRows.map((r) => r.key));
    const candidates = definitions.filter((d) => !unlocked.has(d.key));
    if (candidates.length === 0) return;

    // check() is read-only and each one is independent, so they overlap.
    // Granting stays sequential: it writes, and the XP ledger is the one
    // place where ordering is worth more than a few milliseconds.
    const checks = await Promise.all(
      candidates.map(async (definition) => ({
        definition,
        result: await definition.check(this.prisma, userId, this.context()),
      })),
    );

    for (const { definition, result } of checks) {
      if (result.unlocked) await this.grant(userId, definition);
    }
  }

  private context(): AchievementContext {
    const offered = instanceDomains(this.config);
    return {
      domains: WORK_DOMAINS.filter((domain) => offered.includes(domain)),
    };
  }

  /**
   * Creates the unlock row and credits its XP. Shared by the check-driven
   * path (evaluateOne) and the event-driven one (markVersionLinkClicked), so
   * both get the same concurrency handling and the same "XP only if this
   * call actually created the row" guarantee.
   */
  private async grant(
    userId: string,
    definition: AchievementDefinition,
  ): Promise<void> {
    let created;

    try {
      created = await this.prisma.userAchievement.create({
        data: { userId, key: definition.key },
      });
    } catch (err) {
      // A concurrent evaluate() call (live wiring racing the nightly sweep,
      // or two live sites in the same request) hits the unique constraint —
      // expected under concurrency, not an error. No XP credit in this case:
      // the call that actually created the row already credited it.
      if (isUniqueViolation(err)) {
        this.logger.debug(
          `Achievement ${definition.key} already unlocked for user ${userId} (concurrent)`,
        );
        return;
      }

      throw err;
    }

    await this.xp.award(
      userId,
      XpReason.ACHIEVEMENT_UNLOCKED,
      created.id,
      definition.xpAward,
    );

    // Only benefits async grants (nightly sweep, an import completing while
    // another tab is open) — a live user action already gets this instantly
    // via its own mutation's `invalidates: [keys.gamification.pending()]`.
    this.events.emitToUser(userId, RealtimeEvent.ACHIEVEMENT_UNLOCKED);
  }

  /**
   * "curious_cat" signal: the user clicked the version-number link
   * (home/settings). The only event-granted achievement in the catalogue —
   * the click leaves no other trace in the data model, so there is nothing
   * for a check() to re-derive it from, and the UserAchievement row is
   * itself the record that it happened. Idempotent: the unique constraint on
   * (userId, key) makes a second call a no-op that never re-credits XP.
   */
  async markVersionLinkClicked(userId: string): Promise<void> {
    if (!isGamificationEnabled(this.config)) return;

    const definition = ACHIEVEMENTS.curious_cat;
    const already = await this.prisma.userAchievement.findUnique({
      where: { userId_key: { userId, key: definition.key } },
      select: { id: true },
    });
    if (already) return;

    await this.grant(userId, definition);
  }

  /**
   * The whole catalogue projected for `userId` — one entry per registry key,
   * unlocked or not, for the achievements screen. Empty list rather
   * than an error when gamification is off (the web gates on
   * `appConfig.gamificationEnabled`, so no extra guard here — same shape as
   * `pending()`).
   *
   * A locked secret is returned masked (see `AchievementResponseDto`): its `check()`
   * is never even run, since nothing about it may reach the client.
   */
  async list(userId: string): Promise<AchievementResponseDto[]> {
    if (!isGamificationEnabled(this.config)) return [];

    const socialEnabled = isSocialEnabled(this.config);
    const [unlockedRows, equippedKeys, rarityRows] = await Promise.all([
      this.prisma.userAchievement.findMany({
        where: { userId },
        select: { key: true, unlockedAt: true },
      }),
      this.equippedKeys(userId),
      this.prisma.achievementRarity.findMany(),
    ]);
    const rarityByKey = new Map(
      rarityRows.map((r) => [r.key, toRarity(r.holders, r.eligibleUsers)]),
    );
    const unlockedAtByKey = new Map(
      unlockedRows.map((r) => [r.key, r.unlockedAt]),
    );
    const equipped = new Set(equippedKeys);

    // A socialGated entry can never unlock with social off (evaluateOne
    // skips it), so showing it would only advertise a surface this instance
    // doesn't have — same reasoning as SocialFeatureGuard's 404.
    const definitions = ACHIEVEMENT_LIST.filter(
      (d) => socialEnabled || !d.socialGated,
    );

    return Promise.all(
      definitions.map((definition) =>
        this.project(
          userId,
          definition,
          unlockedAtByKey.get(definition.key),
          equipped.has(definition.key),
          rarityByKey.get(definition.key) ?? null,
        ),
      ),
    );
  }

  private async project(
    userId: string,
    definition: AchievementDefinition,
    unlockedAt: Date | undefined,
    equipped: boolean,
    rarity: AchievementRarityResponseDto | null,
  ): Promise<AchievementResponseDto> {
    const unlocked = unlockedAt !== undefined;

    if (definition.secret && !unlocked) {
      return {
        key: null,
        family: definition.family,
        tierOf: null,
        tier: null,
        xpAward: null,
        secret: true,
        unlocked: false,
        unlockedAt: null,
        progress: null,
        equipped: false,
        rarity,
      };
    }

    const result = await definition.check(this.prisma, userId, this.context());

    return {
      key: definition.key,
      family: definition.family,
      tierOf: definition.tierOf ?? null,
      tier: definition.tier ?? null,
      xpAward: definition.xpAward,
      secret: definition.secret ?? false,
      unlocked,
      unlockedAt: unlockedAt?.toISOString() ?? null,
      progress: result.progress ?? null,
      equipped,
      rarity,
    };
  }

  private async equippedKeys(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { equippedBadgeKeys: true },
    });
    return user?.equippedBadgeKeys ?? [];
  }

  /**
   * Adds `key` to the viewer's badge showcase — idempotent (equipping an
   * already-equipped key is a no-op, not an error). Rejects a secret
   * achievement outright: the whole point of "secret" is that unlocking it
   * doesn't have to mean showing it, and equipping is the one action that
   * would put it on display for every visitor. It never auto-picks or
   * replaces anything: a full showcase must be explicitly thinned by
   * `unequip` first.
   */
  async equip(userId: string, key: string): Promise<string[]> {
    const definition = ACHIEVEMENTS[key];

    if (!definition) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.GamificationAchievementNotFound,
      );
    }

    const unlocked = await this.prisma.userAchievement.findUnique({
      where: { userId_key: { userId, key } },
      select: { id: true },
    });

    if (!unlocked) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.GamificationAchievementNotFound,
      );
    }

    if (definition.secret) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.GamificationBadgeSecret,
        undefined,
        "Cannot equip a secret achievement",
      );
    }

    const current = await this.equippedKeys(userId);
    if (current.includes(key)) return current;

    if (current.length >= MAX_EQUIPPED_BADGES) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.GamificationBadgeLimitReached,
        undefined,
        `Cannot equip more than ${MAX_EQUIPPED_BADGES} badges at once`,
      );
    }

    const next = [...current, key];
    await saveEquippedBadgeKeys(this.prisma, userId, next);
    return next;
  }

  /** Removes `key` from the viewer's badge showcase. Idempotent. */
  async unequip(userId: string, key: string): Promise<string[]> {
    const current = await this.equippedKeys(userId);
    if (!current.includes(key)) return current;

    const next = current.filter((k) => k !== key);
    await saveEquippedBadgeKeys(this.prisma, userId, next);
    return next;
  }

  /**
   * Unlocked achievements the unlock-bubble UI hasn't shown yet, oldest
   * first (the order the bubble sequence should play them in). Empty list
   * rather than an error when gamification is off.
   */
  async pending(userId: string): Promise<PendingAchievementResponseDto[]> {
    if (!isGamificationEnabled(this.config)) return [];

    const rows = await this.prisma.userAchievement.findMany({
      where: { userId, displayedAt: null },
      orderBy: { unlockedAt: "asc" },
    });
    if (rows.length === 0) return [];

    // xpAwarded is read from the XpEntry created for the unlock rather than
    // duplicated on UserAchievement.
    const xpEntries = await this.prisma.xpEntry.findMany({
      where: {
        sourceType: "UserAchievement",
        sourceId: { in: rows.map((r) => r.id) },
        revokedAt: null,
      },
      select: { sourceId: true, amount: true },
    });
    const xpBySourceId = new Map(xpEntries.map((e) => [e.sourceId, e.amount]));

    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      unlockedAt: r.unlockedAt.toISOString(),
      xpAwarded: xpBySourceId.get(r.id) ?? 0,
    }));
  }

  /**
   * Marks one achievement as shown by the unlock-bubble UI. Idempotent (a
   * second call is a no-op) and scoped to `userId` — a mismatch or unknown
   * id both 404, never revealing whether the id belongs to someone else.
   */
  async markDisplayed(userId: string, id: string): Promise<void> {
    const achievement = await this.prisma.userAchievement.findUnique({
      where: { id },
      select: { userId: true, displayedAt: true },
    });

    if (!achievement || achievement.userId !== userId) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.GamificationAchievementNotFound,
      );
    }

    if (achievement.displayedAt !== null) return;

    await this.prisma.userAchievement.update({
      where: { id },
      data: { displayedAt: new Date() },
    });
  }

  /**
   * Nightly safety net: re-evaluates every achievement for the members
   * active these last two days (two, so one failed night is caught up). This
   * catches anything not wired to a live award site, including every existing
   * account's history, with no separate backfill script needed (`check()`
   * never cares whether a row came from live use or an import).
   *
   * Sundays sweep everyone: what moves without the member doing anything
   * (followers, years of membership, API-key-only use) waits a week at most.
   */
  // After the 4 a.m. XP reconciliation it reads, and clear of the 5 a.m.
  // account jobs, which all used to start together.
  @Cron("45 5 * * *", {
    name: JOB_KEYS.GAMIFICATION_ACHIEVEMENTS_SWEEP,
  })
  async runAchievementsSweepJob(): Promise<string | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.GAMIFICATION_ACHIEVEMENTS_SWEEP,
      () => this.sweepAllUsers(),
      (summary) => summary,
    );
  }

  private async sweepAllUsers(): Promise<string> {
    const now = new Date();
    const users = await this.prisma.user.findMany({
      where:
        now.getUTCDay() === 0
          ? {}
          : { lastActiveAt: { gte: sinceDaysAgo(now, 2) } },
      select: { id: true },
    });

    const { failed } = await forEachIsolated(
      users,
      async (user) => {
        await this.evaluate(user.id);
      },
      {
        logger: this.logger,
        label: (user) => `Achievement sweep of ${user.id}`,
        // Every account on Sundays: one at a time, that took as long as the
        // instance had members.
        concurrency: SWEEP_CONCURRENCY,
      },
    );

    const eligible = await this.recomputeRarity();
    return `Swept ${users.length} user(s)${failed ? ` (${failed} failed)` : ""}, rarity over ${eligible} member(s)`;
  }

  /**
   * Snapshots how many eligible members hold each achievement, right after
   * the sweep has granted whatever the day's activity earned — the screen
   * reads this instead of counting on every request. Eligible: onboarded,
   * active within RARITY_ACTIVE_WINDOW_DAYS, neither a Figurant nor hiding
   * their progression (their achievements aren't shown to others either).
   */
  private async recomputeRarity(): Promise<number> {
    const activeSince = sinceDaysAgo(new Date(), RARITY_ACTIVE_WINDOW_DAYS);
    const eligible: Prisma.UserWhereInput = {
      onboarding: { onboardedAt: { not: null } },
      lastActiveAt: { gte: activeSince },
      profileAccess: { not: "GHOST" },
      preferences: { hideProgression: false },
    };
    const [eligibleUsers, counts] = await Promise.all([
      this.prisma.user.count({ where: eligible }),
      this.prisma.userAchievement.groupBy({
        by: ["key"],
        where: { user: eligible },
        _count: { _all: true },
      }),
    ]);
    const holdersByKey = new Map(counts.map((c) => [c.key, c._count._all]));

    await this.prisma.$transaction([
      this.prisma.achievementRarity.deleteMany(),
      this.prisma.achievementRarity.createMany({
        data: ACHIEVEMENT_LIST.map(({ key }) => ({
          key,
          holders: holdersByKey.get(key) ?? 0,
          eligibleUsers,
        })),
      }),
    ]);

    return eligibleUsers;
  }
}
