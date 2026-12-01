import { ErrorCode } from "@loomkeep/shared/catalog";
import { XpReason } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AppException } from "../common/app.exception";
import { sinceDaysAgo } from "../common/date.util";
import { toJsonInput } from "../common/json.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import { isSocialEnabled } from "../social/social.config";
import { isGamificationEnabled } from "./gamification.config";
import { XP_RULES } from "./xp-rules";
import {
  SUBJECT_SOURCE_TYPES,
  resolveXpSubjects,
  type XpSubject,
} from "./xp-subject.util";
import { XP_VERIFIERS, type XpVerifier } from "./xp-verifiers";

// How many XpEntry rows reconcile() verifies per batch, per reason — bounds
// memory on an instance with a large ledger instead of loading it all at once.
const RECONCILE_BATCH_SIZE = 500;

/**
 * Credits, reverses and reconciles the XP ledger — the single write path for
 * `XpEntry`/`UserScore`. `ActivityService.emit` cannot be the base for this:
 * it swallows its own errors and
 * isn't called from every cancellation path, which is fine for a feed but
 * not for a ledger that must never silently drift from the data it's
 * supposed to track.
 */
@Injectable()
export class XpService {
  private readonly logger = new Logger(XpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly jobRuns: JobRunService,
  ) {}

  /**
   * The signed-in user's own XP total, or null when gamification is off.
   *
   * Deliberately lives here rather than being read off the social profile
   * endpoint: the "solo first" guardrail says XP, levels and achievements
   * work with SOCIAL_ENABLED=false, and everything under SocialController
   * is behind SocialFeatureGuard. Reading your own progression must not go
   * through the social surface.
   *
   * Returns the total only — the level is derived client-side by `levelForXp`.
   */
  async myXp(userId: string): Promise<number | null> {
    if (!isGamificationEnabled(this.config)) return null;

    const score = await this.prisma.userScore.findUnique({
      where: { userId },
      select: { xp: true },
    });
    return score?.xp ?? 0;
  }

  /**
   * Credits one XP entry for `reason`/`sourceId`, if the feature is on, the
   * rule isn't social-gated behind a disabled SOCIAL_ENABLED, and the day's
   * cap for this (userId, reason) isn't already reached. No-ops otherwise —
   * every caller fire-and-forgets this the same way `ActivityService.emit`
   * is used elsewhere, so a disabled flag or an exhausted cap is never an
   * error.
   *
   * `amountOverride` covers the reasons with no fixed `amount` in XP_RULES:
   * ACHIEVEMENT_UNLOCKED (the tier's `xpAward`) and the progressive
   * SAGA_COMPLETED / READING_GOAL_REACHED. Every other caller omits it.
   *
   * `subject` is what earned it, for a source the ledger can't look up on its
   * own (a saga read from a provider, a reading goal); otherwise resolved from
   * the source row.
   */
  async award(
    userId: string,
    reason: XpReason,
    sourceId: string,
    amountOverride?: number,
    subject?: XpSubject,
  ): Promise<boolean> {
    const credited =
      (await this.creditEntry(
        userId,
        reason,
        sourceId,
        amountOverride,
        subject ? new Map([[sourceId, subject]]) : undefined,
      )) === "credited";

    if (credited) {
      await this.recomputeScore(userId);
    }

    return credited;
  }

  /**
   * An admin's manual correction: a signed amount, written as its own
   * ADMIN_ADJUSTMENT entry. The nightly reconciliation never touches it —
   * there is no source to verify it against — and it is never revoked: an
   * adjustment is undone by another one of the opposite sign. Refused when it
   * would take the total below zero. Returns the new total.
   */
  async adjust(userId: string, amount: number): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      // Two adjustments read-then-write the same total: serialise them so
      // both can't pass the check against a total the other is changing.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}::text), hashtext(${XpReason.ADMIN_ADJUSTMENT}::text))`;

      const agg = await tx.xpEntry.aggregate({
        where: { userId, revokedAt: null },
        _sum: { amount: true },
      });
      const current = agg._sum.amount ?? 0;
      const next = current + amount;

      if (next < 0) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.GamificationXpBelowZero,
          { current },
        );
      }

      await tx.xpEntry.create({
        data: {
          userId,
          reason: XpReason.ADMIN_ADJUSTMENT,
          sourceType: XP_RULES[XpReason.ADMIN_ADJUSTMENT].sourceType,
          // Each adjustment is its own ledger row; the id only keeps the
          // (user, reason, source) key unique.
          sourceId: randomUUID(),
          amount,
        },
      });
      await this.recomputeScore(userId, tx);
      return next;
    });
  }

  /**
   * Credits the same reason for several sources of one user (bulk watch
   * marking). Each iteration re-checks the daily cap against what's already
   * been credited (including earlier iterations of this same loop), so a
   * large batch can never bypass the cap — it just stops crediting once the
   * cap is hit.
   *
   * The score is resummed once at the end rather than per entry: the resum
   * (rather than an increment) is a deliberate integrity choice, but it
   * scans the user's whole ledger, so doing it once avoids 24 full sums when
   * marking a 24-episode season.
   */
  async awardMany(
    userId: string,
    reason: XpReason,
    sourceIds: string[],
  ): Promise<void> {
    if (!isGamificationEnabled(this.config)) return;

    // One lookup for the whole batch rather than one per entry.
    const subjects = await resolveXpSubjects(
      this.prisma,
      XP_RULES[reason].sourceType,
      sourceIds,
    );
    let credited = false;

    for (const sourceId of sourceIds) {
      const outcome = await this.creditEntry(
        userId,
        reason,
        sourceId,
        undefined,
        subjects,
      );
      // The cap holds for the rest of the batch too: marking a long series
      // used to open a locked transaction per remaining episode just to be
      // told so again.
      if (outcome === "capped") break;
      if (outcome === "credited") credited = true;
    }

    if (credited) await this.recomputeScore(userId);
  }

  /**
   * Writes one ledger row if the feature, the social gate and the daily cap
   * all allow it. "credited" means a row was created — the caller owes a
   * `recomputeScore`; "capped" that the day's cap is reached, for this source
   * and any other of the same reason; "skipped" anything else (feature off,
   * already credited).
   */
  private async creditEntry(
    userId: string,
    reason: XpReason,
    sourceId: string,
    amountOverride?: number,
    subjects?: Map<string, XpSubject>,
  ): Promise<"credited" | "capped" | "skipped"> {
    if (!isGamificationEnabled(this.config)) return "skipped";

    const rule = XP_RULES[reason];
    if (rule.socialGated && !isSocialEnabled(this.config)) return "skipped";
    // ADMIN_ADJUSTMENT has no fixed amount; callers write its signed value
    // directly instead of using this registry-driven path.
    const amount = amountOverride ?? rule.amount;
    if (amount === undefined) return "skipped";

    const subject = (
      subjects ??
      (await resolveXpSubjects(this.prisma, rule.sourceType, [sourceId]))
    ).get(sourceId);
    const data = {
      userId,
      reason,
      sourceType: rule.sourceType,
      sourceId,
      amount,
      title: subject?.title ?? null,
      href: subject?.href ?? null,
      data: toJsonInput(subject?.data ?? {}),
    };
    const cap = rule.dailyCap;

    try {
      // An uncapped reason is a unique milestone: nothing to read first, and
      // the unique constraint is what makes it idempotent.
      if (cap === undefined) {
        await this.prisma.xpEntry.create({ data });
        return "credited";
      }

      return await this.prisma.$transaction(async (tx) => {
        // Serialises concurrent awards for this (user, reason) pair only.
        // Reading the day's count and then inserting is a TOCTOU otherwise:
        // two parallel requests both see the cap as not yet reached and both
        // credit, which the unique constraint can't catch (different
        // sources). Released on commit/rollback, hence _xact_.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}::text), hashtext(${reason}::text))`;

        if (await this.dailyCapReached(tx, userId, reason, cap)) {
          return "capped" as const;
        }

        await tx.xpEntry.create({ data });
        return "credited" as const;
      });
    } catch (err) {
      // A concurrent/retried award() on the same source hits the unique
      // constraint; that is expected under concurrency, not an error.
      if (isUniqueViolation(err)) {
        this.logger.debug(
          `XP entry already exists for ${reason}/${sourceId} (user ${userId})`,
        );
        return "skipped";
      }

      throw err;
    }
  }

  /**
   * Reverses `userId`'s XpEntry rows anchored to one of `sourceIds` (of
   * `sourceType`) — the entry point for every cancellation path (unwatch,
   * delete, …). Stamps them revoked rather than deleting them, so the history
   * can show what was taken back, and resums that user's `UserScore`.
   *
   * `userId` is whoever the XP was credited to, which isn't always the caller:
   * a review vote or a comment reaction credits the author. It is never
   * optional, because some sources are shared catalogue rows — SEASON_COMPLETED
   * is anchored to `Season.id` — and a filter on the source alone revoked the
   * gain of every user who had earned it from that row.
   */
  async revokeBySource(
    userId: string,
    sourceType: string,
    sourceIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (sourceIds.length === 0) return;
    const db = tx ?? this.prisma;

    const { count } = await db.xpEntry.updateMany({
      where: {
        userId,
        sourceType,
        sourceId: { in: sourceIds },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    if (count > 0) await this.recomputeScore(userId, tx);
  }

  /**
   * Nightly control sweep: walks every XpEntry that has a
   * verifier (ADMIN_ADJUSTMENT never does — it's excluded, not treated as
   * always-valid), revokes the ones whose source no longer justifies them,
   * and resums the affected users' `UserScore`. Never creates XP — a
   * non-zero result is a bug signal (a cancellation path that forgot to call
   * `revokeBySource`), not routine housekeeping.
   */
  async reconcile(): Promise<Record<string, number>> {
    const corrections: Record<string, number> = {};
    const affectedUserIds = new Set<string>();

    for (const [reason, verify] of Object.entries(XP_VERIFIERS) as [
      XpReason,
      XpVerifier,
    ][]) {
      const removed = await this.reconcileReason(
        reason,
        verify,
        affectedUserIds,
      );
      if (removed > 0) corrections[reason] = removed;
    }

    await Promise.all(
      [...affectedUserIds].map((userId) => this.recomputeScore(userId)),
    );

    return corrections;
  }

  private async reconcileReason(
    reason: XpReason,
    verify: XpVerifier,
    affectedUserIds: Set<string>,
  ): Promise<number> {
    let removed = 0;
    let cursor: string | undefined;

    for (;;) {
      const batch = await this.prisma.xpEntry.findMany({
        where: { reason, revokedAt: null },
        orderBy: { id: "asc" },
        take: RECONCILE_BATCH_SIZE,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        select: { id: true, sourceId: true, userId: true },
      });
      if (batch.length === 0) break;
      cursor = batch[batch.length - 1].id;

      // One call for the whole batch — see XpVerifier's doc comment.
      const stillValid = await verify(this.prisma, batch);
      const staleIds: string[] = [];

      for (const entry of batch) {
        if (!stillValid.has(entry.id)) {
          staleIds.push(entry.id);
          affectedUserIds.add(entry.userId);
        }
      }

      if (staleIds.length > 0) {
        await this.prisma.xpEntry.updateMany({
          where: { id: { in: staleIds } },
          data: { revokedAt: new Date() },
        });
        removed += staleIds.length;
      }

      if (batch.length < RECONCILE_BATCH_SIZE) break;
    }

    return removed;
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM, {
    name: JOB_KEYS.GAMIFICATION_RECONCILE,
  })
  async runReconcileJob(): Promise<Record<string, number> | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.GAMIFICATION_RECONCILE,
      async () => {
        await this.fillMissingSubjects();
        return this.reconcile();
      },
      summarizeReconcile,
    );
  }

  /**
   * Snapshots the subject of live entries that have none: every entry
   * credited before snapshots existed, then only the odd one whose work was
   * already gone when it was credited. Runs with the nightly sweep rather than
   * a migration because resolving a subject takes the app's own lookups.
   */
  private async fillMissingSubjects(): Promise<void> {
    for (const sourceType of SUBJECT_SOURCE_TYPES) {
      let cursor: string | undefined;

      for (;;) {
        const batch = await this.prisma.xpEntry.findMany({
          where: {
            sourceType,
            revokedAt: null,
            title: null,
            data: { equals: {} },
          },
          orderBy: { id: "asc" },
          take: RECONCILE_BATCH_SIZE,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          select: { id: true, sourceId: true },
        });
        if (batch.length === 0) break;
        cursor = batch[batch.length - 1].id;

        const subjects = await resolveXpSubjects(this.prisma, sourceType, [
          ...new Set(batch.map((entry) => entry.sourceId)),
        ]);

        const unresolvedIds: string[] = [];

        for (const entry of batch) {
          const subject = subjects.get(entry.sourceId);

          if (!subject) {
            unresolvedIds.push(entry.id);
            continue;
          }

          await this.prisma.xpEntry.update({
            where: { id: entry.id },
            data: {
              title: subject.title,
              href: subject.href,
              data: toJsonInput(subject.data),
            },
          });
        }

        // Its source is gone for good: marked, it leaves this query's filter
        // instead of being looked up again every night.
        if (unresolvedIds.length > 0) {
          await this.prisma.xpEntry.updateMany({
            where: { id: { in: unresolvedIds } },
            data: { data: { unresolved: true } },
          });
        }

        if (batch.length < RECONCILE_BATCH_SIZE) break;
      }
    }
  }

  /** Resums `UserScore.xp` for `userId` from its live XpEntry rows — never incremented in place. */
  private async recomputeScore(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    const agg = await db.xpEntry.aggregate({
      where: { userId, revokedAt: null },
      _sum: { amount: true },
    });
    const xp = agg._sum.amount ?? 0;

    await db.userScore.upsert({
      where: { userId },
      update: { xp },
      create: { userId, xp },
    });
  }

  /**
   * Whether `userId` already has `cap` (or more) live XpEntry rows for `reason`
   * over the last 24 hours. A rolling window rather than the user's calendar
   * day: the day follows `User.timezone`, which the user can change at will,
   * and moving it across the date line opened a fresh day — a second cap.
   *
   * Always called inside `creditEntry`'s advisory-locked transaction, hence
   * the `tx` client: counting on one connection and inserting on another
   * would put the race straight back.
   */
  private async dailyCapReached(
    tx: Prisma.TransactionClient,
    userId: string,
    reason: XpReason,
    cap: number,
  ): Promise<boolean> {
    const recent = await tx.xpEntry.count({
      where: {
        userId,
        reason,
        createdAt: { gte: sinceDaysAgo(new Date(), 1) },
        revokedAt: null,
      },
    });
    return recent >= cap;
  }
}

function summarizeReconcile(corrections: Record<string, number>): string {
  const total = Object.values(corrections).reduce((sum, n) => sum + n, 0);
  if (total === 0) return "No corrections needed";
  const detail = Object.entries(corrections)
    .map(([reason, count]) => `${reason} ${count}`)
    .join(", ");
  return `${total} correction(s): ${detail}`;
}
