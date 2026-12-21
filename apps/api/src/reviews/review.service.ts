import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type PagedResult,
  REVIEW_TARGET_DOMAIN,
  REVIEW_VOTE_NOTIFY_THRESHOLD,
} from "@loomkeep/shared/contracts";
import {
  ActivityType,
  NotificationType,
  ProfileAccess,
  type ReviewVisibility,
  ReviewVoteValue,
  WorkTargetType,
  XpReason,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
} from "../common/external-id.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { toRatingStep } from "../common/rating-step.validator";
import { assertGameReleased } from "../games/game-release.util";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { assertMediaReleased } from "../media/movie-release.util";
import { assertAlbumReleased } from "../music/music-release.util";
import { resolveWorkLink } from "../work/work-href.util";

import type { MessageReviewResponseDto } from "../chat/dto/chat-response.dto";
import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import {
  ACHIEVEMENT_KEYS_ON_REVIEW_VOTE_UP,
  ACHIEVEMENT_KEYS_ON_REVIEW_WRITTEN,
} from "../gamification/achievements/triggers";
import { isGamificationEnabled } from "../gamification/gamification.config";
import { fetchXpByUser, withXp } from "../gamification/xp-lookup.util";
import { wordCount } from "../gamification/xp-verifiers";
import { XpService } from "../gamification/xp.service";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityService } from "../social/activity.service";
import { anonymizeAuthor } from "../social/pseudonym.util";
import { isSocialEnabled } from "../social/social.config";
import { VisibilityService } from "../social/visibility.service";
import { resolveReviewVisibility } from "../social/visibility.util";
import { toUserSummaryDto } from "../users/avatar.util";
import { preferencesOf } from "../users/preferences.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { MyReviewResponseDto } from "./dto/my-review-response.dto";
import type { ReviewResponseDto } from "./dto/review-response.dto";
import type { ReviewRevisionResponseDto } from "./dto/review-revision-response.dto";
import type { ReviewSummaryResponseDto } from "./dto/review-summary-response.dto";
import type { ReviewTargetSummaryResponseDto } from "./dto/review-target-summary-response.dto";
import type { UpsertReviewBody } from "./dto/upsert-review.dto";

/** The Loomkeep community's ratings of an episode or season. */
interface CommunityRating {
  reviewCount: number | null;
  reviewAverage: number | null;
  myRating: number | null;
}

// How far past the threshold a burst of concurrent upvotes may land.
const VOTE_NOTIFY_WINDOW = 5;

/** Feed domain for a review target ("GAME" work lives in the GAMES domain…). */

type ReviewRow = {
  id: string;
  targetType: string;
  targetId: string;
  rating: number;
  text: string | null;
  visibility: string;
  spoilerTag: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const AUTHOR_SELECT = {
  ...USER_SUMMARY_SELECT,
  // Only ever used locally to build the withXp gating map below — never
  // forwarded to toUserSummaryDto/the client (that would leak the setting
  // itself, not just its effect).
  preferences: { select: { hideProgression: true } },
} satisfies Prisma.UserSelect;

export type ReviewSort = "useful" | "recent" | "friends";

interface VisibleReview {
  id: string;
  rating: number;
  mine: boolean;
  byFriend: boolean;
}

interface ReviewWriteOptions {
  /**
   * Written by an import: kept off the activity feed, where an export of
   * 2 000 ratings would land as 2 000 milestones dated today.
   */
  imported?: boolean;
}

@Injectable()
export class ReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly activity: ActivityService,
    private readonly xp: XpService,
    private readonly config: ConfigService,
    private readonly achievements: AchievementService,
    private readonly notifications: NotificationService,
  ) {}

  /**
   * Awards the rating/critique XP for a Review write — WORK_RATED always,
   * plus REVIEW_WRITTEN/REVIEW_DETAILED independently once `text` crosses
   * their word thresholds (not mutually exclusive: a long review earns
   * both). Shared by `upsert` (the full editor, which sets text) and
   * `setRating` (rating-only, which preserves whatever text already exists)
   * so both write paths credit consistently — `wordCount` is the same
   * function the nightly reconciliation verifier uses, so live award and
   * reconciliation can never disagree on the threshold.
   */
  private async awardReviewRatingXp(
    userId: string,
    reviewId: string,
    text: string | null,
  ): Promise<void> {
    await this.xp.award(userId, XpReason.WORK_RATED, reviewId);

    if (wordCount(text) >= 40) {
      await this.xp.award(userId, XpReason.REVIEW_WRITTEN, reviewId);
    }

    if (wordCount(text) >= 150) {
      await this.xp.award(userId, XpReason.REVIEW_DETAILED, reviewId);
    }
  }

  private toDto(
    row: ReviewRow,
    author: UserSummaryResponseDto | null,
    votes: { score: number; myVote: ReviewVoteValue | null },
    byFriend = false,
  ): ReviewResponseDto {
    return {
      id: row.id,
      targetType: row.targetType as WorkTargetType,
      targetId: row.targetId,
      rating: row.rating,
      text: row.text,
      visibility: row.visibility as ReviewVisibility,
      spoilerTag: row.spoilerTag,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      author,
      voteScore: votes.score,
      myVote: votes.myVote,
      byFriend,
    };
  }

  /**
   * Net score (upvotes minus downvotes) + the viewer's own vote for several
   * reviews at once, batched to avoid one query per row.
   */
  private async voteInfoBatch(
    reviewIds: string[],
    viewerId: string,
  ): Promise<Map<string, { score: number; myVote: ReviewVoteValue | null }>> {
    const result = new Map<
      string,
      { score: number; myVote: ReviewVoteValue | null }
    >();
    if (reviewIds.length === 0) return result;

    const [grouped, mine] = await Promise.all([
      this.prisma.reviewVote.groupBy({
        by: ["reviewId", "value"],
        where: { reviewId: { in: reviewIds } },
        _count: { _all: true },
      }),
      this.prisma.reviewVote.findMany({
        where: { reviewId: { in: reviewIds }, userId: viewerId },
        select: { reviewId: true, value: true },
      }),
    ]);

    const scores = new Map<string, number>();

    for (const g of grouped) {
      const delta = g.value === "UP" ? g._count._all : -g._count._all;
      scores.set(g.reviewId, (scores.get(g.reviewId) ?? 0) + delta);
    }

    const mineMap = new Map(
      mine.map((m) => [m.reviewId, m.value as ReviewVoteValue]),
    );

    for (const id of reviewIds) {
      result.set(id, {
        score: scores.get(id) ?? 0,
        myVote: mineMap.get(id) ?? null,
      });
    }

    return result;
  }

  private async voteInfo(
    reviewId: string,
    viewerId: string,
  ): Promise<{ score: number; myVote: ReviewVoteValue | null }> {
    const map = await this.voteInfoBatch([reviewId], viewerId);
    return map.get(reviewId) ?? { score: 0, myVote: null };
  }

  /**
   * Casts (or replaces) the viewer's vote on someone else's review — Reddit-
   * style, one active vote per (user, review). Voting on your own review
   * isn't allowed. Social-gated at the controller (a community interaction,
   * like reacting to a comment).
   */
  async vote(
    viewerId: string,
    reviewId: string,
    value: ReviewVoteValue,
  ): Promise<{ score: number; myVote: ReviewVoteValue }> {
    const review = await this.assertVisibleTo(viewerId, reviewId);

    if (review.userId === viewerId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ReviewCannotVoteSelf,
        undefined,
        "You cannot vote on your own review",
      );
    }

    const voteRow = await this.prisma.reviewVote.upsert({
      where: { reviewId_userId: { reviewId, userId: viewerId } },
      update: { value },
      create: { reviewId, userId: viewerId, value },
    });

    // Credited to the review's author, never the voter — and only for UP
    // (the barème excludes DOWN entirely). A DOWN->UP flip re-awards (the
    // vote row's id is stable across the upsert, so this recreates the
    // XpEntry an earlier UP->DOWN would have revoked); an UP->DOWN flip
    // reclaims the credit immediately rather than waiting for the nightly
    // reconciliation — this is a frequent, user-visible transition.
    if (value === ReviewVoteValue.UP && review.userId) {
      await this.xp.award(
        review.userId,
        XpReason.REVIEW_VOTE_RECEIVED,
        voteRow.id,
      );
      await this.achievements.evaluate(
        review.userId,
        ACHIEVEMENT_KEYS_ON_REVIEW_VOTE_UP,
      );
      await this.maybeNotifyVoteThreshold(reviewId, review.userId, review);
    } else if (review.userId) {
      await this.xp.revokeBySource(review.userId, "ReviewVote", [voteRow.id]);
    }

    const info = await this.voteInfo(reviewId, viewerId);
    return { score: info.score, myVote: value };
  }

  /** Tells the author once, when the upvotes reach the threshold, as comment reactions do. */
  private async maybeNotifyVoteThreshold(
    reviewId: string,
    authorId: string,
    target: { targetType: string; targetId: string },
  ): Promise<void> {
    const count = await this.prisma.reviewVote.count({
      where: { reviewId, value: ReviewVoteValue.UP },
    });

    // At or just past the threshold, not exactly on it: two upvotes landing
    // together (9 → 11) each count 11, and neither saw 10. The dedupe key,
    // the threshold's and not the count's, keeps it to one notification;
    // the window keeps a long-popular review from notifying again once
    // that notification is gone.
    if (
      count < REVIEW_VOTE_NOTIFY_THRESHOLD ||
      count >= REVIEW_VOTE_NOTIFY_THRESHOLD + VOTE_NOTIFY_WINDOW
    ) {
      return;
    }

    const copy = (await this.notifications.copyFor(authorId)).reviewVotes;
    const work = await resolveWorkLink(
      this.prisma,
      target.targetType,
      target.targetId,
    );
    await this.notifications.create({
      userId: authorId,
      type: NotificationType.REVIEW_VOTES,
      title: copy.title,
      body: copy.body(REVIEW_VOTE_NOTIFY_THRESHOLD),
      url: work?.href ?? null,
      dedupeKey: `review-votes:${reviewId}:${REVIEW_VOTE_NOTIFY_THRESHOLD}`,
      data: {
        count: REVIEW_VOTE_NOTIFY_THRESHOLD,
        workTitle: work?.title ?? null,
      },
    });
  }

  async unvote(viewerId: string, reviewId: string): Promise<{ score: number }> {
    // Looked up before the delete so revokeBySource still has the id to
    // work with afterwards.
    const existing = await this.prisma.reviewVote.findUnique({
      where: { reviewId_userId: { reviewId, userId: viewerId } },
      select: { id: true, value: true, review: { select: { userId: true } } },
    });

    await this.prisma.reviewVote.deleteMany({
      where: { reviewId, userId: viewerId },
    });

    // Credited to the review's author, not the voter (see vote()).
    if (existing?.value === ReviewVoteValue.UP && existing.review.userId) {
      await this.xp.revokeBySource(existing.review.userId, "ReviewVote", [
        existing.id,
      ]);
    }

    const { score } = await this.voteInfo(reviewId, viewerId);
    return { score };
  }

  /** The current user's own review for a target, or null. Always available. */
  async getMine(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<ReviewResponseDto | null> {
    const row = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
    });
    if (!row) return null;
    const [author, votes] = await Promise.all([
      this.author(userId),
      this.voteInfo(row.id, userId),
    ]);
    return this.toDto(row, author, votes);
  }

  /**
   * A review needs a work, season or episode that exists: nothing checked it,
   * so any id made a review that showed in the author's list, the export and
   * moderation, and a feed event pointing nowhere.
   */
  // A switch rather than a lookup keyed by the type: targetType comes from
  // the request, and an unexpected one must answer 0, not call something.
  private countTarget(
    targetType: WorkTargetType,
    where: { where: { id: string } },
  ): Promise<number> {
    switch (targetType) {
      case WorkTargetType.MEDIA:
        return this.prisma.mediaItem.count(where);
      case WorkTargetType.SEASON:
        return this.prisma.season.count(where);
      case WorkTargetType.EPISODE:
        return this.prisma.episode.count(where);
      case WorkTargetType.GAME:
        return this.prisma.gameItem.count(where);
      case WorkTargetType.BOOK:
        return this.prisma.bookItem.count(where);
      case WorkTargetType.MUSIC:
        return this.prisma.musicItem.count(where);
      default:
        return Promise.resolve(0);
    }
  }

  private async assertTargetExists(
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    const where = { where: { id: targetId } };
    const count = await this.countTarget(targetType, where);

    if (count === 0) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ReviewTargetNotFound,
      );
    }
  }

  /**
   * Creates or updates the user's review for a target, snapshotting the new
   * state as a revision. Not social-gated — rating your own items always works.
   */
  async upsert(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    dto: UpsertReviewBody,
    options: ReviewWriteOptions = {},
  ): Promise<ReviewResponseDto> {
    await this.assertTargetExists(targetType, targetId);
    if (targetType === WorkTargetType.MEDIA)
      await assertMediaReleased(this.prisma, targetId);
    if (targetType === WorkTargetType.GAME)
      await assertGameReleased(this.prisma, targetId);
    if (targetType === WorkTargetType.MUSIC)
      await assertAlbumReleased(this.prisma, targetId);
    const user = preferencesOf(
      await this.prisma.userPreferences.findUnique({
        where: { userId: userId },
        select: { defaultReviewVisibility: true },
      }),
    );
    const visibility = dto.visibility ?? user.defaultReviewVisibility;
    const text = dto.text ?? null;

    // Read, write and snapshot under a lock on this author and target: two
    // saves at once (a double tap, two devices) would otherwise both see no
    // review yet, and each record a revision and a feed event for it.
    const { row, existing, contentChanged } = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}::text), hashtext(${`${targetType}:${targetId}`}::text))`;
        const existing = await tx.review.findUnique({
          where: {
            userId_targetType_targetId: { userId, targetType, targetId },
          },
          select: { rating: true, text: true },
        });

        const row = await tx.review.upsert({
          where: {
            userId_targetType_targetId: { userId, targetType, targetId },
          },
          update: {
            rating: dto.rating,
            text,
            visibility,
            spoilerTag: dto.spoilerTag,
          },
          create: {
            userId,
            targetType,
            targetId,
            rating: dto.rating,
            text,
            visibility,
            spoilerTag: dto.spoilerTag ?? false,
          },
        });

        // A revision only snapshots rating/text — skip it when neither
        // changed (including when only the visibility changed).
        const contentChanged =
          !existing || existing.rating !== dto.rating || existing.text !== text;

        if (contentChanged) {
          await tx.reviewRevision.create({
            data: { reviewId: row.id, rating: dto.rating, text },
          });
        }

        return { row, existing, contentChanged };
      },
    );

    // Audience/spoiler-only edits aren't news: no revision, no feed entry.
    if (contentChanged) {
      if (!options.imported)
        await this.emitReviewed(
          userId,
          row.id,
          targetType,
          targetId,
          dto.rating,
        );
      await this.awardReviewRatingXp(userId, row.id, text);
    }

    // first_take unlocks off the review's creation, not every edit.
    if (!existing) {
      await this.achievements.evaluate(
        userId,
        ACHIEVEMENT_KEYS_ON_REVIEW_WRITTEN,
      );
    }

    const [author, votes] = await Promise.all([
      this.author(userId),
      this.voteInfo(row.id, userId),
    ]);
    return this.toDto(row, author, votes);
  }

  /**
   * Bulk-deletes several of the user's reviews by review id (revisions
   * cascade). Scoped to `userId`, so unknown/foreign ids are silently ignored.
   * Returns the number actually deleted.
   */
  async removeMany(userId: string, ids: string[]): Promise<number> {
    const { count } = await this.prisma.review.deleteMany({
      where: { id: { in: ids }, userId },
    });
    // One call clears WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED for every
    // deleted review, regardless of reason (see XpService.revokeBySource).
    // Scoped to `userId` like the delete: a foreign id leaves its author's XP.
    await this.xp.revokeBySource(userId, "Review", ids);
    return count;
  }

  /**
   * Bulk-changes the audience of several of the user's reviews by review id.
   * Visibility isn't part of the revision snapshot (which tracks rating/text),
   * so no revision is recorded. Returns the number actually updated.
   */
  async setVisibilityMany(
    userId: string,
    ids: string[],
    visibility: ReviewVisibility,
  ): Promise<number> {
    const { count } = await this.prisma.review.updateMany({
      where: { id: { in: ids }, userId },
      data: { visibility },
    });
    return count;
  }

  async remove(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    // Looked up before the delete so revokeBySource still has the id to
    // work with afterwards.
    const existing = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { id: true },
    });

    const { count } = await this.prisma.review.deleteMany({
      where: { userId, targetType, targetId },
    });
    if (count === 0)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ReviewNotFound);

    if (existing) await this.xp.revokeBySource(userId, "Review", [existing.id]);
  }

  /**
   * Moderation take-down: a review has no tombstone (nothing hangs off it
   * the way replies hang off a comment), so it is deleted outright, with its
   * XP. Returns what the DSA statement of reasons needs, captured before the
   * row disappears.
   */
  async adminRemove(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ authorId: string | null; rating: number; text: string | null }> {
    const db = tx ?? this.prisma;
    const review = await db.review.findUnique({
      where: { id },
      select: { id: true, userId: true, rating: true, text: true },
    });
    if (!review)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ReviewNotFound);

    await db.review.delete({ where: { id } });

    // A detached review (deleted account) has no XP left to take back.
    if (review.userId) {
      await this.xp.revokeBySource(review.userId, "Review", [id], tx);
    }

    return {
      authorId: review.userId,
      rating: review.rating,
      text: review.text,
    };
  }

  async revisions(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<ReviewRevisionResponseDto[]> {
    const review = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { id: true },
    });
    if (!review) return [];
    const rows = await this.prisma.reviewRevision.findMany({
      where: { reviewId: review.id },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => ({
      rating: r.rating,
      text: r.text,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async listMine(userId: string): Promise<MyReviewResponseDto[]> {
    const rows = await this.prisma.review.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });
    const [author, targets, voteMap] = await Promise.all([
      this.author(userId),
      this.resolveTargets(rows),
      this.voteInfoBatch(
        rows.map((r) => r.id),
        userId,
      ),
    ]);
    return rows.map((r) => ({
      ...this.toDto(r, author, voteMap.get(r.id) ?? { score: 0, myVote: null }),
      target: targets.get(`${r.targetType}:${r.targetId}`) ?? null,
    }));
  }

  /**
   * Reviews as a message's card shows them, by id: the ones still there. A
   * review sent in a conversation was shared on purpose by its author, so its
   * own audience doesn't apply.
   */
  async messageCards(
    ids: string[],
  ): Promise<Map<string, MessageReviewResponseDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.review.findMany({
      where: { id: { in: ids } },
    });
    const targets = await this.resolveTargets(rows);
    return new Map(
      rows.map((r) => [
        r.id,
        {
          id: r.id,
          rating: r.rating,
          text: r.text,
          spoiler: r.spoilerTag,
          target: targets.get(`${r.targetType}:${r.targetId}`) ?? null,
        },
      ]),
    );
  }

  /**
   * Resolves display info (title + image) for the work each review targets,
   * batched per type. A SEASON or EPISODE resolves to its series' title,
   * poster and page, plus its own season/episode numbers.
   */
  private async resolveTargets(
    rows: { targetType: string; targetId: string }[],
  ): Promise<Map<string, ReviewTargetSummaryResponseDto>> {
    const idsByType = new Map<string, string[]>();

    for (const r of rows) {
      const arr = idsByType.get(r.targetType) ?? [];
      arr.push(r.targetId);
      idsByType.set(r.targetType, arr);
    }

    const map = new Map<string, ReviewTargetSummaryResponseDto>();

    const add = (
      type: string,
      items: {
        id: string;
        title: string;
        image: string | null;
        href: string | null;
      }[],
    ) => {
      for (const i of items) {
        map.set(`${type}:${i.id}`, {
          title: i.title,
          imageUrl: i.image,
          href: i.href,
        });
      }
    };

    const seasonIds = idsByType.get(WorkTargetType.SEASON);
    const episodeIds = idsByType.get(WorkTargetType.EPISODE);
    const [seasons, episodes] = await Promise.all([
      seasonIds?.length
        ? this.prisma.season.findMany({
            where: { id: { in: seasonIds } },
            select: { id: true, number: true, mediaItemId: true },
          })
        : [],
      episodeIds?.length
        ? this.prisma.episode.findMany({
            where: { id: { in: episodeIds } },
            select: {
              id: true,
              number: true,
              season: { select: { number: true, mediaItemId: true } },
            },
          })
        : [],
    ]);

    const mediaIds = [
      ...(idsByType.get(WorkTargetType.MEDIA) ?? []),
      ...seasons.map((s) => s.mediaItemId),
      ...episodes.map((e) => e.season.mediaItemId),
    ];

    if (mediaIds.length) {
      const items = await this.prisma.mediaItem.findMany({
        where: { id: { in: mediaIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          type: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        WorkTargetType.MEDIA,
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref(
            "media",
            canonicalExternalId(i, i.externalIds),
            i.type.toLowerCase(),
          ),
        })),
      );

      for (const s of seasons) {
        const series = map.get(`${WorkTargetType.MEDIA}:${s.mediaItemId}`);

        if (series) {
          map.set(`${WorkTargetType.SEASON}:${s.id}`, {
            ...series,
            seasonNumber: s.number,
          });
        }
      }

      for (const e of episodes) {
        const series = map.get(
          `${WorkTargetType.MEDIA}:${e.season.mediaItemId}`,
        );

        if (series) {
          map.set(`${WorkTargetType.EPISODE}:${e.id}`, {
            ...series,
            seasonNumber: e.season.number,
            episodeNumber: e.number,
          });
        }
      }
    }

    const gameIds = idsByType.get(WorkTargetType.GAME);

    if (gameIds?.length) {
      const items = await this.prisma.gameItem.findMany({
        where: { id: { in: gameIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        WorkTargetType.GAME,
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("games", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    const bookIds = idsByType.get(WorkTargetType.BOOK);

    if (bookIds?.length) {
      const items = await this.prisma.bookItem.findMany({
        where: { id: { in: bookIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        WorkTargetType.BOOK,
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("books", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    const musicIds = idsByType.get(WorkTargetType.MUSIC);

    if (musicIds?.length) {
      const items = await this.prisma.musicItem.findMany({
        where: { id: { in: musicIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        WorkTargetType.MUSIC,
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("music", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    return map;
  }

  /**
   * Builds the client route to a work's detail page from its canonical source
   * id. Media nests the type (`/app/media/movie/42`); the others are flat. Returns
   * null when the source id is missing (no browsable target).
   */
  private detailHref(
    domain: "media" | "games" | "books" | "music",
    sourceId: string,
    mediaType?: string,
  ): string | null {
    if (!sourceId) return null;
    return domain === "media"
      ? `/app/media/${mediaType}/${sourceId}`
      : `/app/${domain}/${sourceId}`;
  }

  /**
   * The review, when the viewer may see it by the rules of `listForTarget`
   * (audience, profile access, blocks). One they can't see answers 404, like
   * one that doesn't exist: voting on or reporting it would confirm it does.
   */
  async assertVisibleTo(
    viewerId: string,
    reviewId: string,
  ): Promise<{ userId: string | null; targetType: string; targetId: string }> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: {
        userId: true,
        targetType: true,
        targetId: true,
        visibility: true,
        user: { select: { id: true, profileAccess: true } },
      },
    });

    const visible =
      review !== null &&
      (!review.user ||
        resolveReviewVisibility(
          review.visibility,
          review.user.profileAccess,
          await this.visibility.getRelation(viewerId, review.user),
        ));

    if (!review || !visible) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ReviewNotFound);
    }

    return review;
  }

  /**
   * The reviews of a target the viewer may see, newest first, their own
   * included: each author's relationship and the review's own audience
   * decide. A Figurant's review is always reachable (their own audience
   * choice doesn't apply — they have no friends by design) but never counts
   * as a friend's: that would narrow the pseudonym down to the viewer's
   * friend list. Only what sorting and the summary need is read here.
   */
  private async visibleReviews(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<VisibleReview[]> {
    const rows = await this.prisma.review.findMany({
      where: { targetType, targetId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        rating: true,
        visibility: true,
        user: { select: { id: true, profileAccess: true } },
      },
    });
    const relations = await this.visibility.getRelations(
      viewerId,
      rows.flatMap((r) => (r.user && r.user.id !== viewerId ? [r.user] : [])),
    );

    return rows.flatMap((row): VisibleReview[] => {
      const base = { id: row.id, rating: row.rating };
      // Deleted author: the review stays as anonymous content, with no
      // relationship left to gate it on.
      if (!row.user) return [{ ...base, mine: false, byFriend: false }];

      if (row.user.id === viewerId) {
        return [{ ...base, mine: true, byFriend: false }];
      }

      const relation = relations.get(row.user.id)!;

      if (
        !resolveReviewVisibility(
          row.visibility,
          row.user.profileAccess,
          relation,
        )
      ) {
        return [];
      }

      const byFriend =
        relation.isFriend && row.user.profileAccess !== ProfileAccess.GHOST;
      return [{ ...base, mine: false, byFriend }];
    });
  }

  /**
   * Others' reviews of a target, one page in the viewer's chosen order. The
   * viewer's own review has its own route, so it is left out. Social-gated
   * at the controller.
   */
  async listForTarget(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    page: { sort: ReviewSort; skip: number; take: number },
  ): Promise<PagedResult<ReviewResponseDto>> {
    const others = (
      await this.visibleReviews(viewerId, targetType, targetId)
    ).filter((r) => !r.mine);
    let ordered =
      page.sort === "friends" ? others.filter((r) => r.byFriend) : others;
    let votes: Map<string, { score: number; myVote: ReviewVoteValue | null }>;

    if (page.sort === "useful") {
      votes = await this.voteInfoBatch(
        ordered.map((r) => r.id),
        viewerId,
      );
      const score = (id: string) => votes.get(id)?.score ?? 0;
      // A stable sort: equal scores keep the newest first.
      ordered = [...ordered].sort((a, b) => score(b.id) - score(a.id));
    }

    const window = ordered.slice(page.skip, page.skip + page.take + 1);
    const shown = window.slice(0, page.take);
    votes ??= await this.voteInfoBatch(
      shown.map((r) => r.id),
      viewerId,
    );

    return {
      items: await this.reviewDtos(
        viewerId,
        targetType,
        targetId,
        shown,
        votes,
      ),
      hasMore: window.length > page.take,
    };
  }

  /** The count, averages and spread of the reviews the viewer may see, theirs included. */
  async summaryForTarget(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<ReviewSummaryResponseDto> {
    const visible = await this.visibleReviews(viewerId, targetType, targetId);
    const mean = (ratings: number[]) =>
      ratings.length === 0
        ? null
        : ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
    const distribution = Array<number>(11).fill(0);
    for (const review of visible) distribution[Math.round(review.rating)]++;

    return {
      count: visible.length,
      othersCount: visible.filter((r) => !r.mine).length,
      average: mean(visible.map((r) => r.rating)),
      friendsAverage: mean(
        visible.filter((r) => r.byFriend).map((r) => r.rating),
      ),
      distribution,
    };
  }

  /** Full DTOs for one page of visible reviews, in the page's order. */
  private async reviewDtos(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    page: VisibleReview[],
    votes: Map<string, { score: number; myVote: ReviewVoteValue | null }>,
  ): Promise<ReviewResponseDto[]> {
    if (page.length === 0) return [];
    const rows = await this.prisma.review.findMany({
      where: { id: { in: page.map((r) => r.id) } },
      include: { user: { select: AUTHOR_SELECT } },
    });
    const rowById = new Map(rows.map((r) => [r.id, r]));
    const authors = rows.flatMap((r) => (r.user ? [r.user] : []));
    const xpMap = await fetchXpByUser(this.prisma, [
      ...new Set(authors.map((a) => a.id)),
    ]);
    // Same rows AUTHOR_SELECT already fetched for profileAccess/anonymized —
    // reused here instead of a second query (see xp-lookup.util.ts's doc
    // comment on withXp).
    const hideProgressionByUser = new Map(
      authors.map((a) => [a.id, a.preferences?.hideProgression ?? false]),
    );
    const gamificationEnabled = isGamificationEnabled(this.config);

    return page.flatMap((visible) => {
      const row = rowById.get(visible.id);
      if (!row) return [];
      const voteInfo = votes.get(row.id) ?? { score: 0, myVote: null };
      if (!row.user) return [this.toDto(row, null, voteInfo)];

      const shown = anonymizeAuthor(
        toUserSummaryDto(row.user),
        viewerId,
        targetType,
        targetId,
      );
      return [
        this.toDto(
          row,
          withXp(
            shown,
            viewerId,
            xpMap,
            gamificationEnabled,
            hideProgressionByUser,
          ),
          voteInfo,
          visible.byFriend,
        ),
      ];
    });
  }

  /**
   * Per target: how many reviews the viewer can see, their average, and the
   * viewer's own rating — for lists of episodes/seasons, in one query. Same
   * visibility rules as `listForTarget`. With social features off, reviews
   * are private to their author, so only the viewer's own rating is given.
   */
  async communityRatings(
    viewerId: string,
    targetType: WorkTargetType,
    targetIds: string[],
  ): Promise<Map<string, CommunityRating>> {
    const result = new Map<string, CommunityRating>();
    if (targetIds.length === 0) return result;

    const social = isSocialEnabled(this.config);
    const rows = await this.prisma.review.findMany({
      where: {
        targetType,
        targetId: { in: targetIds },
        ...(social ? {} : { userId: viewerId }),
      },
      select: {
        targetId: true,
        rating: true,
        visibility: true,
        user: { select: { id: true, profileAccess: true } },
      },
    });

    // One relationship lookup per author, not per review.
    const canSee = new Map<string, Promise<boolean>>();

    const visible = (row: (typeof rows)[number]): Promise<boolean> => {
      const author = row.user;
      if (!author || author.id === viewerId) return Promise.resolve(true);
      const key = `${author.id}:${row.visibility}`;
      let check = canSee.get(key);

      if (!check) {
        check = this.visibility
          .getRelation(viewerId, author)
          .then((relation) =>
            resolveReviewVisibility(
              row.visibility,
              author.profileAccess,
              relation,
            ),
          );
        canSee.set(key, check);
      }

      return check;
    };

    const ratings = new Map<string, number[]>();
    const mine = new Map<string, number>();

    for (const row of rows) {
      if (row.user?.id === viewerId) mine.set(row.targetId, row.rating);
      if (!(await visible(row))) continue;
      const list = ratings.get(row.targetId);
      if (list) list.push(row.rating);
      else ratings.set(row.targetId, [row.rating]);
    }

    for (const targetId of targetIds) {
      const list = ratings.get(targetId) ?? [];
      result.set(targetId, {
        reviewCount: social ? list.length : null,
        reviewAverage:
          social && list.length > 0
            ? list.reduce((sum, r) => sum + r, 0) / list.length
            : null,
        myRating: mine.get(targetId) ?? null,
      });
    }

    return result;
  }

  // Library entry DTO ratings are projected from reviews.

  async getRatings(
    userId: string,
    targetType: WorkTargetType,
    targetIds: string[],
  ): Promise<Map<string, number>> {
    if (targetIds.length === 0) return new Map();
    const rows = await this.prisma.review.findMany({
      where: { userId, targetType, targetId: { in: targetIds } },
      select: { targetId: true, rating: true },
    });
    return new Map(rows.map((r) => [r.targetId, r.rating]));
  }

  async getRating(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<number | null> {
    const row = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { rating: true },
    });
    return row?.rating ?? null;
  }

  /**
   * Sets only the rating for a target, preserving any existing review text and
   * audience, and recording a revision. `null` removes the review entirely (a
   * review can't exist without a rating). Not social-gated.
   */
  async setRating(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    rawRating: number | null,
    options: ReviewWriteOptions = {},
  ): Promise<void> {
    const rating = rawRating === null ? null : toRatingStep(rawRating);
    if (rating !== null && targetType === WorkTargetType.MEDIA)
      await assertMediaReleased(this.prisma, targetId);
    if (rating !== null && targetType === WorkTargetType.GAME)
      await assertGameReleased(this.prisma, targetId);
    if (rating !== null && targetType === WorkTargetType.MUSIC)
      await assertAlbumReleased(this.prisma, targetId);

    if (rating === null) {
      // Looked up before the delete so revokeBySource still has the id to
      // work with afterwards — this is the "structural deletion" case (see
      // the [G1b] plan), unlike a mere text shortening on update below.
      const existing = await this.prisma.review.findUnique({
        where: { userId_targetType_targetId: { userId, targetType, targetId } },
        select: { id: true },
      });
      await this.prisma.review.deleteMany({
        where: { userId, targetType, targetId },
      });
      if (existing)
        await this.xp.revokeBySource(userId, "Review", [existing.id]);
      return;
    }

    const existing = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { rating: true, text: true },
    });

    let reviewId: string;
    let text: string | null;

    if (existing) {
      if (existing.rating === rating) return;
      const row = await this.prisma.review.update({
        where: { userId_targetType_targetId: { userId, targetType, targetId } },
        data: { rating },
      });
      await this.prisma.reviewRevision.create({
        data: { reviewId: row.id, rating, text: existing.text },
      });
      reviewId = row.id;
      text = existing.text;
    } else {
      const user = preferencesOf(
        await this.prisma.userPreferences.findUnique({
          where: { userId: userId },
          select: { defaultReviewVisibility: true },
        }),
      );
      let row;

      try {
        row = await this.prisma.review.create({
          data: {
            userId,
            targetType,
            targetId,
            rating,
            visibility: user.defaultReviewVisibility,
          },
        });
      } catch (err) {
        // A concurrent rating of the same work (two taps, two tabs) created
        // the review between the lookup above and here: go again, which now
        // takes the update path against that row.
        if (!isUniqueViolation(err)) throw err;
        return this.setRating(userId, targetType, targetId, rating, options);
      }

      await this.prisma.reviewRevision.create({
        data: { reviewId: row.id, rating },
      });
      reviewId = row.id;
      text = null;

      // first_take unlocks off the review's creation, not every rating edit
      // (the `existing` branch above never reaches here).
      await this.achievements.evaluate(
        userId,
        ACHIEVEMENT_KEYS_ON_REVIEW_WRITTEN,
      );
    }

    if (!options.imported)
      await this.emitReviewed(userId, reviewId, targetType, targetId, rating);
    // Not revoked here on a text shortening — see awardReviewRatingXp's doc
    // comment; the nightly reconciliation is the safety net for that case.
    await this.awardReviewRatingXp(userId, reviewId, text);
  }

  /**
   * Records a REVIEWED activity event for a review write (from either the full
   * editor or the quick-rating path). A work-level review is a home-feed
   * milestone; season/episode reviews stay on the profile timeline (per the
   * feed matrix). A season or episode review is recorded against its show,
   * like SEASON_FINISHED, with the season/episode numbers in `data` — the
   * feed only snapshots catalogue works. Linked to the review (`sourceId`)
   * so the feed can hold it to the review's own audience. No-op for unknown
   * target types.
   */
  private async emitReviewed(
    userId: string,
    reviewId: string,
    targetType: WorkTargetType,
    targetId: string,
    rating: number,
  ): Promise<void> {
    const domain = REVIEW_TARGET_DOMAIN[targetType];
    if (!domain) return;

    const work = await this.reviewedWork(targetType, targetId);
    if (!work) return;

    await this.activity.emit({
      userId,
      type: ActivityType.REVIEWED,
      domain,
      targetType: work.targetType,
      targetId: work.targetId,
      level: work.level,
      homeFeed: work.level === "WORK",
      data: { rating, ...work.data },
      sourceType: "Review",
      sourceId: reviewId,
    });
  }

  /** The catalogue work a review's activity event points at. */
  private async reviewedWork(
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<{
    targetType: string;
    targetId: string;
    level: "WORK" | "SEASON" | "EPISODE";
    data: Record<string, number>;
  } | null> {
    if (targetType === WorkTargetType.SEASON) {
      const season = await this.prisma.season.findUnique({
        where: { id: targetId },
        select: { number: true, mediaItemId: true },
      });
      if (!season) return null;
      return {
        targetType: WorkTargetType.MEDIA,
        targetId: season.mediaItemId,
        level: "SEASON",
        data: { seasonNumber: season.number },
      };
    }

    if (targetType === WorkTargetType.EPISODE) {
      const episode = await this.prisma.episode.findUnique({
        where: { id: targetId },
        select: {
          number: true,
          season: { select: { number: true, mediaItemId: true } },
        },
      });
      if (!episode) return null;
      return {
        targetType: WorkTargetType.MEDIA,
        targetId: episode.season.mediaItemId,
        level: "EPISODE",
        data: {
          seasonNumber: episode.season.number,
          episodeNumber: episode.number,
        },
      };
    }

    return { targetType, targetId, level: "WORK", data: {} };
  }

  private async author(userId: string): Promise<UserSummaryResponseDto> {
    const [user, xpMap] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: AUTHOR_SELECT,
      }),
      fetchXpByUser(this.prisma, [userId]),
    ]);
    return withXp(
      toUserSummaryDto(user),
      userId,
      xpMap,
      isGamificationEnabled(this.config),
      new Map([[userId, user.preferences?.hideProgression ?? false]]),
    );
  }
}
