import type { ReportCategory } from "@loomkeep/shared/enums";
import { RatingBucketResponseDto } from "../../stats/dto/rating-bucket-response.dto";
import { AdminSocialActivityTrendResponseDto } from "./admin-social-activity-trend-response.dto";

/** Instance-wide social counters, all time. */
export class AdminSocialTotalsResponseDto {
  reviews!: number;

  /** Comments still standing (tombstones excluded). */
  comments!: number;
  lists!: number;

  /** Accepted follow edges only — pending requests aren't a relationship yet. */
  follows!: number;
  reactions!: number;

  /** ReviewVote rows with an UP value. */
  helpfulVotes!: number;
  blocks!: number;

  /**
   * Share (0-100) of all comments ever written that are now tombstones —
   * author self-deletion and admin takedown alike, they read the same to a
   * thread's readers.
   */
  deletedCommentPercent!: number;
}

export class AdminReportCategoryCountResponseDto {
  category!: ReportCategory;
  count!: number;
}

export class AdminReportsStatsResponseDto {
  pending!: number;
  resolved!: number;

  /** Median `resolvedAt - createdAt` over closed reports, in hours; null when none are closed. */
  medianResolutionHours!: number | null;

  /**
   * Share (0-100) of *closed* reports that were acted on (RESOLVED) rather
   * than dismissed. Pending reports are excluded — they have no verdict yet.
   * Null when nothing is closed.
   */
  foundedPercent!: number | null;

  /**
   * Descending, every category with at least one report. Excludes reports
   * filed before the category/motif picker existed (`category: null`) — an
   * "unknown" bucket would just be noise on an instance old enough to have
   * pre-picker rows.
   */
  byCategory!: AdminReportCategoryCountResponseDto[];
}

export class AdminTopContributorResponseDto {
  username!: string;

  /** Reviews + comments (tombstones excluded), all time. */
  contributions!: number;
}

export class AdminInstanceRatingsResponseDto {
  /** Always the 10 buckets, zero-filled. */
  distribution!: RatingBucketResponseDto[];
  average!: number | null;

  /** Reviews behind the distribution. */
  total!: number;
}

export class AdminSocialStatsResponseDto {
  generatedAt!: string;
  totals!: AdminSocialTotalsResponseDto;
  activity!: AdminSocialActivityTrendResponseDto;
  reports!: AdminReportsStatsResponseDto;
  ratings!: AdminInstanceRatingsResponseDto;

  /** Descending, top few only. */
  topContributors!: AdminTopContributorResponseDto[];

  /** Accounts that ever posted a review or a comment. */
  contributors!: number;

  /** Accounts that never did. `contributors + readers` is the account total. */
  readers!: number;
}
