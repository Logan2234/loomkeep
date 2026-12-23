import type { TrendPeriod } from "@loomkeep/shared/contracts";
import type { ReportCategory } from "@loomkeep/shared/enums";
import { FollowStatus, ReviewVoteValue } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isSocialEnabled } from "../instance-settings/social.config";
import { PrismaService } from "../prisma/prisma.service";
import { reportFigures } from "../reports/report-figures.queries";
import {
  computeAverageRating,
  computeRatingDistribution,
} from "../stats/rating-distribution.util";
import { percent } from "./admin-catalogue-stats.util";
import {
  contributorIds,
  rankByCategory,
  rankContributors,
  rankReporters,
  type ContributionCounts,
} from "./admin-social-stats.util";
import { bucketize, trendBucketStarts } from "./admin-stats.util";
import type { AdminReportsSummaryResponseDto } from "./dto/admin-reports-summary-response.dto";
import type { AdminSocialActivityTrendResponseDto } from "./dto/admin-social-activity-trend-response.dto";
import type { AdminSocialSectionDto } from "./dto/admin-social-section-response.dto";
import type { AdminSocialStatsResponseDto } from "./dto/admin-social-stats-response.dto";

/** Default bucket size of the "Activité sociale" card before the user picks one. */
const DEFAULT_PERIOD: TrendPeriod = "week";

/**
 * "Social" section of /admin/stats.
 *
 * SOCIAL_ENABLED is read as data, not as a guard: the section is one block of
 * an admin page whose other sections must keep rendering, so a disabled
 * instance gets `{ enabled: false }` instead of the 404 `SocialFeatureGuard`
 * throws on genuine social routes.
 */
@Injectable()
export class AdminSocialStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getSection(): Promise<AdminSocialSectionDto> {
    if (!isSocialEnabled(this.config)) return { enabled: false };
    return { enabled: true, ...(await this.getStats()) };
  }

  private async getStats(): Promise<AdminSocialStatsResponseDto> {
    const now = new Date();
    const [totals, activity, reports, ratings, contribution] =
      await Promise.all([
        this.totals(),
        this.getActivityTrend(DEFAULT_PERIOD, now),
        this.reports(),
        this.ratings(),
        this.contribution(),
      ]);

    return {
      generatedAt: now.toISOString(),
      totals,
      activity,
      reports,
      ratings,
      ...contribution,
    };
  }

  /** Reviews + comments created per bucket — the card's period picker re-queries this alone. */
  async getActivityTrend(
    period: TrendPeriod,
    now = new Date(),
  ): Promise<AdminSocialActivityTrendResponseDto> {
    const starts = trendBucketStarts(period, now);
    const since = { gte: starts[0] };

    const [reviews, comments] = await Promise.all([
      this.prisma.review.findMany({
        where: { createdAt: since },
        select: { createdAt: true },
      }),
      // Tombstones stay in the curve: they *were* written, and dropping them
      // would rewrite the past every time a comment is deleted.
      this.prisma.comment.findMany({
        where: { createdAt: since },
        select: { createdAt: true },
      }),
    ]);

    const points = bucketize(
      [...reviews.map((r) => r.createdAt), ...comments.map((c) => c.createdAt)],
      starts,
    );

    return {
      period,
      points,
      total: points.reduce((sum, p) => sum + p.count, 0),
    };
  }

  private async totals(): Promise<AdminSocialStatsResponseDto["totals"]> {
    const [
      reviews,
      comments,
      commentsEver,
      lists,
      follows,
      reactions,
      helpfulVotes,
      blocks,
    ] = await Promise.all([
      this.prisma.review.count(),
      this.prisma.comment.count({ where: { deletedAt: null } }),
      this.prisma.comment.count(),
      this.prisma.list.count(),
      this.prisma.follow.count({ where: { status: FollowStatus.ACCEPTED } }),
      this.prisma.commentReaction.count(),
      this.prisma.reviewVote.count({ where: { value: ReviewVoteValue.UP } }),
      this.prisma.block.count(),
    ]);

    return {
      reviews,
      comments,
      lists,
      follows,
      reactions,
      helpfulVotes,
      blocks,
      deletedCommentPercent: percent(commentsEver - comments, commentsEver),
    };
  }

  /**
   * Page-header figures over the whole queue, not the current page on screen.
   * Same figures as the stats page's, so the two can't disagree.
   */
  async reportQueueSummary(): Promise<AdminReportsSummaryResponseDto> {
    const [figures, byReporter] = await Promise.all([
      reportFigures(this.prisma),
      this.prisma.report.groupBy({
        by: ["reporterId"],
        _count: { _all: true },
      }),
    ]);

    // Reports from a deleted reporter (reporterId SetNull) aren't attributable
    // to anyone, so they're excluded from the per-reporter ranking below.
    const counts = new Map(
      byReporter
        .filter((r) => r.reporterId !== null)
        .map((r) => [r.reporterId as string, r._count._all] as const),
    );
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...counts.keys()] } },
      select: { id: true, username: true },
    });

    return {
      ...figures,
      topReporters: rankReporters(
        counts,
        new Map(users.map((u) => [u.id, u.username])),
      ),
    };
  }

  private async reports(): Promise<AdminSocialStatsResponseDto["reports"]> {
    const [{ dismissed: _dismissed, ...figures }, byCategory] =
      await Promise.all([
        reportFigures(this.prisma),
        this.prisma.report.groupBy({
          by: ["category"],
          where: { category: { not: null } },
          _count: { _all: true },
        }),
      ]);

    return {
      ...figures,
      byCategory: rankByCategory(
        new Map(
          byCategory.map((r) => [
            // Narrowed by the `not: null` filter above.
            r.category as ReportCategory,
            r._count._all,
          ]),
        ),
      ),
    };
  }

  /** Every review on the instance, all accounts — the instance's own taste curve. */
  private async ratings(): Promise<AdminSocialStatsResponseDto["ratings"]> {
    const rows = await this.prisma.review.findMany({
      select: { rating: true },
    });
    const ratings = rows.map((r) => r.rating);

    return {
      distribution: computeRatingDistribution(ratings),
      average: computeAverageRating(ratings),
      total: ratings.length,
    };
  }

  /**
   * Who writes and who only reads. The denominator is every account on the
   * instance: there is no stored notion of "socially active" account to narrow
   * it to (`enabledDomains` is about media domains, not about the social
   * surface), so a narrower split would be an invented one.
   */
  private async contribution(): Promise<
    Pick<
      AdminSocialStatsResponseDto,
      "topContributors" | "contributors" | "readers"
    >
  > {
    const [accounts, reviewRows, commentRows] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.review.groupBy({ by: ["userId"], _count: { _all: true } }),
      this.prisma.comment.groupBy({
        by: ["authorId"],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    // Reviews/comments from a deleted account (userId/authorId SetNull)
    // aren't attributable to anyone, so they're excluded from contribution
    // rankings.
    const counts: ContributionCounts = {
      reviews: new Map(
        reviewRows
          .filter((r) => r.userId !== null)
          .map((r) => [r.userId as string, r._count._all]),
      ),
      comments: new Map(
        commentRows
          .filter((c) => c.authorId !== null)
          .map((c) => [c.authorId as string, c._count._all]),
      ),
    };

    const contributors = contributorIds(counts);
    const usernames = await this.prisma.user.findMany({
      where: { id: { in: [...contributors] } },
      select: { id: true, username: true },
    });

    return {
      topContributors: rankContributors(
        counts,
        new Map(usernames.map((u) => [u.id, u.username])),
      ),
      contributors: contributors.size,
      readers: Math.max(0, accounts - contributors.size),
    };
  }
}
