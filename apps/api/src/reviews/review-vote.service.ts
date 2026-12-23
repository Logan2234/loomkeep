import { ErrorCode } from "@loomkeep/shared/catalog";
import { REVIEW_VOTE_NOTIFY_THRESHOLD } from "@loomkeep/shared/contracts";
import {
  NotificationType,
  ReviewVoteValue,
  XpReason,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { ACHIEVEMENT_KEYS_ON_REVIEW_VOTE_UP } from "../gamification/achievements/triggers";
import { XpService } from "../gamification/xp.service";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { resolveWorkLink } from "../work/work-href.util";
import { voteInfo } from "./review-vote.queries";
import { ReviewService } from "./review.service";

// How far past the threshold a burst of concurrent upvotes may land.
const VOTE_NOTIFY_WINDOW = 5;

/**
 * Votes on reviews: their XP, and the news to the author once they add up.
 */
@Injectable()
export class ReviewVoteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly notifications: NotificationService,
    private readonly reviews: ReviewService,
  ) {}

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
    const review = await this.reviews.assertVisibleTo(viewerId, reviewId);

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

    const info = await voteInfo(this.prisma, reviewId, viewerId);
    return { score: info.score, myVote: value };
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

    const { score } = await voteInfo(this.prisma, reviewId, viewerId);
    return { score };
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
}
