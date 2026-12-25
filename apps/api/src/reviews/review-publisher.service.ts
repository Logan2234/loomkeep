import { REVIEW_TARGET_DOMAIN } from "@loomkeep/shared/contracts";
import { ActivityType, WorkTargetType, XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { isDetailedReview, isWrittenReview } from "../gamification/xp-rules";
import { XpService } from "../gamification/xp.service";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityService } from "../social/activity.service";

/**
 * What a review or a rating earns and announces, whichever of ReviewService and
 * RatingService wrote it.
 */
@Injectable()
export class ReviewPublisherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly xp: XpService,
  ) {}

  /**
   * Awards the rating/critique XP for a Review write — WORK_RATED always,
   * plus REVIEW_WRITTEN/REVIEW_DETAILED independently once `text` crosses
   * their word thresholds (not mutually exclusive: a long review earns
   * both). Shared by `upsert` (the full editor, which sets text) and
   * `setRating` (rating-only, which preserves whatever text already exists)
   * so both write paths credit consistently.
   */
  async awardReviewRatingXp(
    userId: string,
    reviewId: string,
    text: string | null,
  ): Promise<void> {
    await this.xp.award(userId, XpReason.WORK_RATED, reviewId);

    if (isWrittenReview(text)) {
      await this.xp.award(userId, XpReason.REVIEW_WRITTEN, reviewId);
    }

    if (isDetailedReview(text)) {
      await this.xp.award(userId, XpReason.REVIEW_DETAILED, reviewId);
    }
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
  async emitReviewed(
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
}
