import type { RatingVsCommunityDto } from "@loomkeep/shared/contracts";
import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import {
  InsufficientRatingVsCommunityResponseDto,
  SufficientRatingVsCommunityResponseDto,
} from "./rating-vs-community-response.dto";

export class MonthCountResponseDto {
  /** e.g. "2026-07". */
  month!: string;
  count!: number;
}

@ApiExtraModels(
  SufficientRatingVsCommunityResponseDto,
  InsufficientRatingVsCommunityResponseDto,
)
/**
 * The Social section on /stats — gated by SOCIAL_ENABLED (invisible, not
 * empty, on self-host). All figures are the viewer's own activity; nothing
 * here needs a visibility check since it's always self-view (mirrors /stats
 * being a private dashboard).
 */
export class SocialStatsResponseDto {
  reviewsWritten!: number;

  /** Across reviews with non-empty text; null when none do. */
  avgReviewLength!: number | null;

  @ApiProperty({
    oneOf: [
      { $ref: getSchemaPath(SufficientRatingVsCommunityResponseDto) },
      { $ref: getSchemaPath(InsufficientRatingVsCommunityResponseDto) },
    ],
  })
  ratingVsCommunity!: RatingVsCommunityDto;

  commentsWritten!: number;
  rootCommentsCount!: number;
  replyCommentsCount!: number;

  /** 0..1, 0 when `commentsWritten` is 0. */
  spoilerCommentRatio!: number;

  /** Edits made across all your reviews (ReviewRevision rows). */
  reviewRevisionsCount!: number;

  /** UP votes received on your reviews. */
  helpfulVotesReceived!: number;

  /** UP votes on your single most-voted review; null when you have none. */
  mostVotedReviewVotes!: number | null;
  reactionsGiven!: number;
  reactionsReceived!: number;
  listsWritten!: number;
  listsPublicCount!: number;

  /** Last 12 calendar months, zero-filled, chronological. */
  newFollowersByMonth!: MonthCountResponseDto[];

  /** Of the followers gained across those 12 months, the share you follow back. */
  followerReciprocityRate!: number;

  /** Reviews + comments per month, last 12 months, zero-filled. */
  socialActivityByMonth!: MonthCountResponseDto[];

  /** Consecutive days with a review or comment, same rule as the video streak. */
  contributionStreakDays!: number;
}
