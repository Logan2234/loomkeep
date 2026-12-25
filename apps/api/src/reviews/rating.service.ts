import { WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isUniqueViolation } from "../common/prisma-error.util";
import { toRatingStep } from "../common/rating-step.validator";
import { assertGameReleased } from "../games/game-release.util";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { ACHIEVEMENT_KEYS_ON_REVIEW_WRITTEN } from "../gamification/achievements/triggers";
import { XpService } from "../gamification/xp.service";
import { isSocialEnabled } from "../instance-settings/social.config";
import { assertMediaReleased } from "../media/movie-release.util";
import { assertAlbumReleased } from "../music/music-release.util";
import { PrismaService } from "../prisma/prisma.service";
import { VisibilityService } from "../social/visibility.service";
import { resolveReviewVisibility } from "../social/visibility.util";
import { preferencesOf } from "../users/preferences.util";
import { ReviewPublisherService } from "./review-publisher.service";
import type { ReviewWriteOptions } from "./review.types";

/** The Loomkeep community's ratings of an episode or season. */
interface CommunityRating {
  reviewCount: number | null;
  reviewAverage: number | null;
  myRating: number | null;
}

/**
 * The /10 ratings, which live on Review rows: one's own, and the community's.
 */
@Injectable()
export class RatingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly xp: XpService,
    private readonly config: ConfigService,
    private readonly achievements: AchievementService,
    private readonly publisher: ReviewPublisherService,
  ) {}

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
      await this.publisher.emitReviewed(
        userId,
        reviewId,
        targetType,
        targetId,
        rating,
      );
    // Not revoked here on a text shortening — see awardReviewRatingXp's doc
    // comment; the nightly reconciliation is the safety net for that case.
    await this.publisher.awardReviewRatingXp(userId, reviewId, text);
  }
}
