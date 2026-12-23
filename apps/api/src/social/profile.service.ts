import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  Domain,
  type ListVisibility,
  ProfileAccess,
  type ReviewVisibility,
  VisibilityFacet,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../common/app.exception";
import type { AchievementResponseDto } from "../gamification/achievements/dto/achievement-response.dto";
import { ACHIEVEMENTS } from "../gamification/achievements/registry";
import { isGamificationEnabled } from "../gamification/gamification.config";
import { PrismaService } from "../prisma/prisma.service";
import { activityDates } from "../stats/activity-dates";
import {
  activeWeekDays,
  computeStreak,
  isStreakSecuredToday,
} from "../stats/video-temporal.util";
import { avatarUrl } from "../users/avatar.util";
import { preferencesOf } from "../users/preferences.util";
import { isSuspended } from "../users/suspension.util";
import type { ConnectionResponseDto } from "./dto/connection-response.dto";
import type { ProfileActivityStatsResponseDto } from "./dto/profile-activity-stats-response.dto";
import type { ProfileDomainStatResponseDto } from "./dto/profile-domain-stat-response.dto";
import type { SocialProfileResponseDto } from "./dto/social-profile-response.dto";
import { FollowService } from "./follow.service";
import { SOCIAL_DOMAINS } from "./social.constants";
import { VisibilityService } from "./visibility.service";
import {
  resolveFacet,
  resolveOwnVisibility,
  resolveProfileVisibility,
  type ViewerRelation,
} from "./visibility.util";

const EMPTY_ACTIVITY_STATS: ProfileActivityStatsResponseDto = {
  visible: false,
  streakDays: 0,
  streakSecuredToday: false,
  week: [],
};

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly follow: FollowService,
    private readonly config: ConfigService,
  ) {}

  /** Builds a user's profile as seen by `viewerId`, or 404 if not reachable. */
  async getProfile(
    viewerId: string,
    username: string,
  ): Promise<SocialProfileResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        id: true,
        username: true,
        displayName: true,
        bio: true,
        profileAccess: true,
        createdAt: true,
        avatarUpdatedAt: true,
        preferences: { select: { hideProgression: true } },
        equippedBadgeKeys: true,
        suspendedUntil: true,
      },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const relation = await this.visibility.getRelation(viewerId, target);
    const visibility = resolveProfileVisibility(target.profileAccess, relation);

    if (visibility === "hidden") {
      // GHOST or a block in either direction: the profile must not exist.
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    }

    if (visibility === "locked") {
      // PRIVATE stranger: expose identity + the follow-request affordance only.
      // No content (bio, counts, library) ever leaves the server here.
      return {
        id: target.id,
        username: target.username,
        displayName: target.displayName,
        avatarUrl: avatarUrl(target),
        bio: null,
        profileAccess: target.profileAccess as ProfileAccess,
        createdAt: target.createdAt.toISOString(),
        followerCount: 0,
        followingCount: 0,
        relationship: this.visibility.toRelationshipDto(relation),
        domains: [],
        activityStats: EMPTY_ACTIVITY_STATS,
        xp: null,
        equippedBadges: [],
        reviewsCount: 0,
        commentsCount: 0,
        listsCount: 0,
        locked: true,
      };
    }

    const [followerCount, followingCount, settings] = await Promise.all([
      this.prisma.follow.count({
        where: { followeeId: target.id, status: "ACCEPTED" },
      }),
      this.prisma.follow.count({
        where: { followerId: target.id, status: "ACCEPTED" },
      }),
      this.visibility.getSettingsMap(target.id),
    ]);

    const domains: ProfileDomainStatResponseDto[] = [];

    for (const domain of SOCIAL_DOMAINS) {
      const audience = this.visibility.audienceFor(
        settings,
        domain,
        VisibilityFacet.LIBRARY,
      );
      const visible = resolveFacet(target.profileAccess, audience, relation);
      const [count, favorites] = visible
        ? await Promise.all([
            this.countLibrary(target.id, domain),
            this.countFavorites(target.id, domain),
          ])
        : [0, 0];
      domains.push({ domain, visible, count, favorites });
    }

    // The owner always sees their real progress; anyone else who reaches the
    // profile sees it unless the target turned `hideProgression` on — the
    // same single rule as the leaderboard and the level badge on reviews and
    // comments. `UserScore` is only read when gamification is actually on, so
    // a self-hoster running with it off never pays that query.
    const gamificationEnabled = isGamificationEnabled(this.config);
    const xpVisible =
      relation.isSelf || !preferencesOf(target.preferences).hideProgression;

    const [
      activityStats,
      xp,
      equippedBadges,
      reviewsCount,
      commentsCount,
      listsCount,
    ] = await Promise.all([
      this.computeActivityStats(target.id, relation.isSelf),
      gamificationEnabled && xpVisible
        ? this.fetchRealXp(target.id)
        : Promise.resolve(null),
      gamificationEnabled && xpVisible
        ? this.fetchEquippedBadges(target.id, target.equippedBadgeKeys)
        : Promise.resolve([]),
      this.countOwnVisible(
        this.prisma.review.findMany({
          where: { userId: target.id },
          select: { visibility: true },
        }),
        target.profileAccess,
        relation,
      ),
      this.prisma.comment.count({
        where: { authorId: target.id, deletedAt: null },
      }),
      this.countOwnVisible(
        this.prisma.list.findMany({
          where: { userId: target.id },
          select: { visibility: true },
        }),
        target.profileAccess,
        relation,
      ),
    ]);

    return {
      id: target.id,
      username: target.username,
      displayName: target.displayName,
      avatarUrl: avatarUrl(target),
      bio: target.bio,
      profileAccess: target.profileAccess as ProfileAccess,
      createdAt: target.createdAt.toISOString(),
      followerCount,
      followingCount,
      relationship: this.visibility.toRelationshipDto(relation),
      domains,
      activityStats,
      xp,
      equippedBadges,
      reviewsCount,
      commentsCount,
      listsCount,
      locked: false,
    };
  }

  /** A user's total XP, or 0 if they have no `UserScore` row yet (see `fetchXpByUser`). */
  private async fetchRealXp(userId: string): Promise<number> {
    const score = await this.prisma.userScore.findUnique({
      where: { userId },
    });
    return score?.xp ?? 0;
  }

  /**
   * Projects the target's equipped keys into full `AchievementResponseDto`s for
   * the profile showcase. A key with no matching `UserAchievement` row (the
   * unlock was somehow reversed, or the registry entry no longer exists) is
   * dropped rather than shown half-populated — equipping already guarantees
   * "unlocked and not secret" at write time, this is just re-deriving the
   * display shape, not re-validating the business rule.
   */
  private async fetchEquippedBadges(
    userId: string,
    keys: string[],
  ): Promise<AchievementResponseDto[]> {
    if (keys.length === 0) return [];

    const rows = await this.prisma.userAchievement.findMany({
      where: { userId, key: { in: keys } },
      select: { key: true, unlockedAt: true },
    });
    const unlockedAtByKey = new Map(rows.map((r) => [r.key, r.unlockedAt]));

    return keys.flatMap((key): AchievementResponseDto[] => {
      const definition = ACHIEVEMENTS[key];
      const unlockedAt = unlockedAtByKey.get(key);
      if (!definition || !unlockedAt) return [];

      return [
        {
          key: definition.key,
          family: definition.family,
          tierOf: definition.tierOf ?? null,
          tier: definition.tier ?? null,
          xpAward: definition.xpAward,
          secret: false,
          unlocked: true,
          unlockedAt: unlockedAt.toISOString(),
          progress: null,
          equipped: true,
          // Shown on the achievements screen only, not in a showcase.
          rarity: null,
        },
      ];
    });
  }

  /**
   * Resolves a profile for its activity timeline: the target `{ id,
   * profileAccess }` when the viewer may see its content, `null` when the
   * profile is only a locked preview (reachable identity, no content), and a
   * 404 when it must stay hidden (GHOST or a block).
   */
  /**
   * Whose library `username` is, and which of its domains the viewer may
   * see: the same LIBRARY facet as the profile's per-domain counts. A locked
   * private profile shows none; 404 when the profile must stay hidden.
   */
  async libraryVisibility(
    viewerId: string,
    username: string,
  ): Promise<{ userId: string; isSelf: boolean; domains: Domain[] }> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true, suspendedUntil: true },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const relation = await this.visibility.getRelation(viewerId, target);
    const visibility = resolveProfileVisibility(target.profileAccess, relation);
    if (visibility === "hidden")
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    if (visibility === "locked")
      return { userId: target.id, isSelf: relation.isSelf, domains: [] };

    const settings = await this.visibility.getSettingsMap(target.id);
    const domains = SOCIAL_DOMAINS.filter((domain) =>
      resolveFacet(
        target.profileAccess,
        this.visibility.audienceFor(settings, domain, VisibilityFacet.LIBRARY),
        relation,
      ),
    );
    return { userId: target.id, isSelf: relation.isSelf, domains };
  }

  async resolveTimelineTarget(
    viewerId: string,
    username: string,
  ): Promise<{ id: string; profileAccess: string } | null> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true, suspendedUntil: true },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const relation = await this.visibility.getRelation(viewerId, target);
    const visibility = resolveProfileVisibility(target.profileAccess, relation);
    if (visibility === "hidden")
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    if (visibility === "locked") return null;
    return target;
  }

  /**
   * The id of a profile the viewer may report: anything they can reach, a
   * locked private preview included (its name and photo are on show). 404s
   * when the profile must stay hidden.
   */
  async reportTargetId(viewerId: string, username: string): Promise<string> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true, suspendedUntil: true },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const relation = await this.visibility.getRelation(viewerId, target);
    if (resolveProfileVisibility(target.profileAccess, relation) === "hidden")
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    return target.id;
  }

  /**
   * A user's followers, gated the same way as their profile content: hidden
   * for GHOST/blocked, empty for a locked private stranger, full list
   * otherwise (public, self, or an accepted friend of a private account).
   */
  async listFollowers(
    viewerId: string,
    username: string,
  ): Promise<ConnectionResponseDto[]> {
    const targetId = await this.resolveConnectionsTarget(viewerId, username);
    if (!targetId) return [];
    const followers = await this.follow.listFollowers(targetId);
    return this.follow.withViewerRelation(viewerId, followers);
  }

  /** A user's followed accounts — same gating as {@link listFollowers}. */
  async listFollowing(
    viewerId: string,
    username: string,
  ): Promise<ConnectionResponseDto[]> {
    const targetId = await this.resolveConnectionsTarget(viewerId, username);
    if (!targetId) return [];
    const following = await this.follow.listFollowing(targetId);
    return this.follow.withViewerRelation(viewerId, following);
  }

  // Resolves `username` to an id the viewer may see the connections of, or
  // `null` when the profile is locked (empty list, not an error). 404s when
  // the profile must not be revealed to exist (GHOST/blocked).
  private async resolveConnectionsTarget(
    viewerId: string,
    username: string,
  ): Promise<string | null> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true, suspendedUntil: true },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const relation = await this.visibility.getRelation(viewerId, target);
    const visibility = resolveProfileVisibility(target.profileAccess, relation);
    if (visibility === "hidden")
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    if (visibility === "locked") return null;
    return target.id;
  }

  private countLibrary(userId: string, domain: Domain): Promise<number> {
    return this.countEntries(userId, domain, false);
  }

  private countFavorites(userId: string, domain: Domain): Promise<number> {
    return this.countEntries(userId, domain, true);
  }

  /** Entry count in one domain's own table — every domain has the same two columns. */
  private countEntries(
    userId: string,
    domain: Domain,
    favoritesOnly: boolean,
  ): Promise<number> {
    const where = favoritesOnly ? { userId, favorite: true } : { userId };

    switch (domain) {
      case Domain.MEDIA:
        return this.prisma.mediaEntry.count({ where });
      case Domain.GAMES:
        return this.prisma.gameEntry.count({ where });
      case Domain.BOOKS:
        return this.prisma.bookEntry.count({ where });
      case Domain.MUSIC:
        return this.prisma.musicEntry.count({ where });
      default:
        return Promise.resolve(0);
    }
  }

  // Counts rows carrying their own explicit visibility (Review/List) that
  // the viewer may see — same `resolveOwnVisibility` rule as their activity
  // feed entries.
  private async countOwnVisible(
    rows: Promise<{ visibility: ReviewVisibility | ListVisibility }[]>,
    access: ProfileAccess,
    relation: ViewerRelation,
  ): Promise<number> {
    return (await rows).filter((r) =>
      resolveOwnVisibility(r.visibility, access, relation),
    ).length;
  }

  /**
   * The activity streak shown on a profile: consecutive days with a dated
   * watch (TMDB specials aside), game session or reading session. Shown to
   * anyone who reaches the profile whatever its Activité facets — a run of
   * days says nothing about what was watched, played or read.
   */
  private async computeActivityStats(
    userId: string,
    isSelf: boolean,
  ): Promise<ProfileActivityStatsResponseDto> {
    const now = new Date();
    const dates = await activityDates(this.prisma, userId);

    return {
      visible: true,
      streakDays: computeStreak(dates, now),
      streakSecuredToday: isStreakSecuredToday(dates, now),
      week: isSelf ? activeWeekDays(dates, now) : [],
    };
  }
}
