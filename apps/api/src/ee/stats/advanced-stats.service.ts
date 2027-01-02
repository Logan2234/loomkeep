import type {
  StatsDomain,
  StatsWindow,
  WatchStaleness,
} from "@loomkeep/shared/contracts";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import { episodeRuntimeFor } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { DAY_MS } from "../../common/date.util";
import { mainCategories } from "../../podcasts/podcast-categories.util";
import {
  listenedShows,
  releaseListening,
} from "../../podcasts/podcast-listens.queries";
import { PrismaService } from "../../prisma/prisma.service";
import { RatingService } from "../../reviews/rating.service";
import { AdvancedStatsHolder } from "../../stats/advanced-stats.holder";
import type {
  AdvancedStatsSource,
  BookAdvanced,
  BookInput,
  GameAdvanced,
  GameInput,
  MusicAdvanced,
  MusicInput,
  OverviewAdvanced,
  OverviewInput,
  PodcastAdvanced,
  VideoAdvanced,
  VideoInput,
} from "../../stats/advanced-stats.source";
import type { ActivityDayResponseDto } from "../../stats/dto/activity-day-response.dto";
import type { PodcastTemporalResponseDto } from "../../stats/dto/podcast-stats-response.dto";
import type { SocialStatsResponseDto } from "../../stats/dto/social-stats-response.dto";
import type { VideoTemporalResponseDto } from "../../stats/dto/video-temporal-response.dto";
import { computeRatingDistribution } from "../../stats/rating-distribution.util";
import { VideoStatsService } from "../../stats/video-stats.service";
import {
  computeHeatmap,
  computeHourCounts,
  computeMonthlyCounts,
  computeMonthlyMinutes,
  computeStreak,
  computeWeekdayCounts,
  computeYearlyMinutes,
  mostActiveYear,
  windowStart,
} from "../../stats/video-temporal.util";
import { timezoneOf } from "../../users/user.queries";
import { calendarDates } from "../../work/activity-dates.queries";
import { LicenseService } from "../licensing/license.service";
import {
  computeDecadeHistogram,
  computeLongestBinge,
  toRankedList,
} from "./aggregates.util";
import { computeCountries } from "./countries.util";
import { rankListens } from "./podcast-ranking.util";
import { computePossessionBreakdown } from "./possession.util";
import { computeAverageRatingByGroup } from "./rating-by-group.util";
import {
  computeAvgReviewLength,
  computeRatingVsCommunity,
  computeReciprocityRate,
  computeSpoilerRatio,
} from "./social-stats.util";

const YEAR_DAYS = 365;

/** Under this many new episodes heard, how soon says nothing yet. */
const MIN_RELEASES = 5;

/**
 * The advanced statistics (rankings, comparisons, timelines). StatsService
 * and VideoStatsService compute the free fields and call in here for the rest,
 * only for a premium account: this service only checks the instance license.
 */
@Injectable()
export class AdvancedStatsService implements AdvancedStatsSource {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
    private readonly videoStats: VideoStatsService,
    private readonly license: LicenseService,
    holder: AdvancedStatsHolder,
  ) {
    holder.source = this;
  }

  overview({ ratings, rows }: OverviewInput): OverviewAdvanced | null {
    if (!this.license.isActive()) return null;

    return {
      ratingDistribution: computeRatingDistribution(ratings),
      decades: computeDecadeHistogram(rows.map((r) => r.releaseDate)),
      possession: computePossessionBreakdown(
        rows.flatMap((r) => r.ownershipStatus ?? []),
      ),
    };
  }

  async video(
    userId: string,
    { episodeWatches, completedMovies }: VideoInput,
  ): Promise<VideoAdvanced | null> {
    if (!this.license.isActive()) return null;

    const [staleness, moviesRewatchedCount] = await Promise.all([
      this.videoStats.fetchInProgressStaleness(userId),
      this.prisma.movieReplay.count({
        where: { mediaEntry: { userId } },
      }),
    ]);

    const genreCounts = new Map<string, number>();

    for (const w of episodeWatches) {
      for (const g of w.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }

    for (const m of completedMovies) {
      for (const g of m.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + m.viewings);
      }
    }

    const sortedByRuntime = completedMovies
      .filter(
        (m): m is typeof m & { runtimeMin: number } =>
          m.runtimeMin !== null && m.runtimeMin > 0,
      )
      .sort((a, b) => b.runtimeMin - a.runtimeMin);
    const longest = sortedByRuntime[0];
    const shortest = sortedByRuntime[sortedByRuntime.length - 1];

    return {
      longestFilm: longest
        ? {
            title: longest.title,
            minutes: longest.runtimeMin,
            href: longest.href,
          }
        : null,
      shortestFilm: shortest
        ? {
            title: shortest.title,
            minutes: shortest.runtimeMin,
            href: shortest.href,
          }
        : null,
      genres: [...genreCounts.entries()]
        .map(([genre, count]) => ({ genre, count }))
        .sort((a, b) => b.count - a.count),
      pausedCount: staleness.filter((s) => s.staleness === "PAUSED").length,
      forgottenCount: staleness.filter((s) => s.staleness === "FORGOTTEN")
        .length,
      moviesRewatchedCount,
      countries: computeCountries(episodeWatches, completedMovies),
      longestBingeCount: computeLongestBinge(
        episodeWatches.flatMap((w) => (w.watchedAt ? [w.watchedAt] : [])),
      ),
    };
  }

  async games(
    userId: string,
    { entries }: GameInput,
  ): Promise<GameAdvanced | null> {
    if (!this.license.isActive()) return null;

    const ratingMap = await this.ratings.getRatings(
      userId,
      "GAME",
      entries.map((e) => e.itemId),
    );

    const platformCounts = new Map<string, number>();
    const genreCounts = new Map<string, number>();

    for (const e of entries) {
      for (const p of e.platforms) {
        platformCounts.set(p, (platformCounts.get(p) ?? 0) + 1);
      }

      for (const g of e.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }

    return {
      topGamesByPlaytime: entries
        .filter((e) => e.playtimeMinutes > 0)
        .sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
        .map((e) => ({
          title: e.title,
          minutes: e.playtimeMinutes,
          href: e.href,
        })),
      topPlatforms: toRankedList(platformCounts),
      topGenres: toRankedList(genreCounts),
      avgRatingByPlatform: computeAverageRatingByGroup(
        entries.map((e) => ({
          groups: e.platforms,
          rating: ratingMap.get(e.itemId) ?? null,
        })),
      ),
      avgRatingByGenre: computeAverageRatingByGroup(
        entries.map((e) => ({
          groups: e.genres,
          rating: ratingMap.get(e.itemId) ?? null,
        })),
      ),
    };
  }

  books({ entries }: BookInput): BookAdvanced | null {
    if (!this.license.isActive()) return null;

    const readWithPages = entries.filter(
      (e): e is typeof e & { pageCount: number } =>
        e.status === "READ" && e.pageCount !== null && e.pageCount > 0,
    );
    const sortedByPages = [...readWithPages].sort(
      (a, b) => b.pageCount - a.pageCount,
    );
    const longest = sortedByPages[0];
    const shortest = sortedByPages[sortedByPages.length - 1];

    const pagesByAuthor = new Map<string, number>();

    for (const e of readWithPages) {
      for (const author of e.authors) {
        pagesByAuthor.set(
          author,
          (pagesByAuthor.get(author) ?? 0) + e.pageCount,
        );
      }
    }

    return {
      longestBook: longest
        ? {
            title: longest.title,
            pages: longest.pageCount,
            href: longest.href,
          }
        : null,
      shortestBook: shortest
        ? {
            title: shortest.title,
            pages: shortest.pageCount,
            href: shortest.href,
          }
        : null,
      topAuthorsByPages: [...pagesByAuthor.entries()]
        .map(([author, pages]) => ({ author, pages }))
        .sort((a, b) => b.pages - a.pages),
      distinctAuthorsCount: new Set(entries.flatMap((e) => e.authors)).size,
    };
  }

  music({ entries }: MusicInput): MusicAdvanced | null {
    if (!this.license.isActive()) return null;

    const artistListens = new Map<string, number>();
    const typeCounts = new Map<string, number>();
    const relistened = new Map<string, number>();
    let listens = 0;
    let relistens = 0;

    for (const e of entries) {
      const type = e.albumType ?? "Other";
      typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
      if (!e.listened) continue;

      const albumListens = 1 + e.relistens;
      listens += albumListens;
      relistens += e.relistens;

      for (const artist of e.artists) {
        artistListens.set(
          artist,
          (artistListens.get(artist) ?? 0) + albumListens,
        );
      }

      if (e.relistens > 0) {
        relistened.set(e.title, (relistened.get(e.title) ?? 0) + e.relistens);
      }
    }

    return {
      topArtists: toRankedList(artistListens),
      releaseTypeSplit: toRankedList(typeCounts),
      mostRelistened: toRankedList(relistened),
      relistenShare: listens > 0 ? relistens / listens : 0,
    };
  }

  async podcasts(
    userId: string,
    dormant: WatchStaleness[],
  ): Promise<PodcastAdvanced | null> {
    if (!this.license.isActive()) return null;

    const [shows, releases] = await Promise.all([
      listenedShows(this.prisma, userId),
      releaseListening(this.prisma, userId),
    ]);

    return {
      topGenres: rankListens(shows, (show) => mainCategories(show.genres)),
      topAuthors: rankListens(shows, (show) =>
        show.author ? [show.author] : [],
      ),
      releaseListening:
        releases.medianHours !== null && releases.episodes >= MIN_RELEASES
          ? {
              medianHours: releases.medianHours,
              withinWeekShare: releases.withinWeek / releases.episodes,
            }
          : null,
      pausedCount: dormant.filter((kind) => kind === "PAUSED").length,
      forgottenCount: dormant.filter((kind) => kind === "FORGOTTEN").length,
    };
  }

  async podcastTemporal(
    userId: string,
    period: StatsWindow,
  ): Promise<PodcastTemporalResponseDto | null> {
    if (!this.license.isActive()) return null;

    const [listens, timezone] = await Promise.all([
      this.prisma.podcastListen.findMany({
        where: {
          userId,
          listenedAt: {
            not: null,
            gte: windowStart(period, new Date()) ?? undefined,
          },
        },
        select: { listenedAt: true },
      }),
      timezoneOf(this.prisma, userId),
    ]);
    const dates = listens.flatMap((listen) => listen.listenedAt ?? []);
    return {
      byWeekday: computeWeekdayCounts(dates, timezone),
      byHour: computeHourCounts(dates, timezone),
    };
  }

  // The monthly/yearly bars span their natural range; only the
  // weekday and hourly curves respect `period`.

  async videoTemporal(
    userId: string,
    period: StatsWindow,
  ): Promise<VideoTemporalResponseDto | null> {
    if (!this.license.isActive()) return null;

    const watches = await this.prisma.episodeWatch.findMany({
      // Filter in PostgreSQL because EpisodeWatch grows without bound.
      where: {
        userId,
        watchedAt: { not: null },
        episode: { season: { number: { not: 0 } } },
      },
      select: {
        watchedAt: true,
        episode: {
          select: {
            runtimeMin: true,
            season: {
              select: {
                mediaItem: { select: { type: true, runtimeMin: true } },
              },
            },
          },
        },
      },
    });

    // Runtime-wise a no-op — the `where` above already excluded these. Prisma
    // types `watchedAt` as nullable regardless of the filter, and this is
    // what narrows it for everything below.
    const regular = watches.filter(
      (w): w is (typeof watches)[number] & { watchedAt: Date } =>
        w.watchedAt !== null,
    );
    const now = new Date();
    const start = windowStart(period, now);
    const inWindow = start
      ? regular.filter((w) => w.watchedAt >= start)
      : regular;

    const datedMinutes = regular.map((w) => ({
      watchedAt: w.watchedAt,
      minutes: episodeRuntimeFor(
        w.episode.season.mediaItem.type,
        w.episode.runtimeMin,
        w.episode.season.mediaItem.runtimeMin,
      ),
    }));
    const yearlyMinutes = computeYearlyMinutes(datedMinutes);
    const timezone = await timezoneOf(this.prisma, userId);

    return {
      byWeekday: computeWeekdayCounts(
        inWindow.map((w) => w.watchedAt),
        timezone,
      ),
      byHour: computeHourCounts(
        inWindow.map((w) => w.watchedAt),
        timezone,
      ),
      monthlyMinutes: computeMonthlyMinutes(datedMinutes, 12, now),
      yearlyMinutes,
      mostActiveYear: mostActiveYear(yearlyMinutes),
    };
  }

  async activityYear(
    userId: string,
    domains: StatsDomain[],
  ): Promise<ActivityDayResponseDto[] | null> {
    if (!this.license.isActive()) return null;

    const now = new Date();
    // Reaches past the first day drawn, to have all its hours.
    const since = new Date(now.getTime() - YEAR_DAYS * DAY_MS);
    return computeHeatmap(
      await calendarDates(this.prisma, userId, domains, since),
      YEAR_DAYS,
      now,
    );
  }

  async social(userId: string): Promise<SocialStatsResponseDto | null> {
    if (!this.license.isActive()) return null;

    const now = new Date();
    const twelveMonthsAgo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
    );

    const [
      reviews,
      comments,
      reactionsGiven,
      reactionsReceived,
      lists,
      newFollowers,
    ] = await Promise.all([
      this.prisma.review.findMany({
        where: { userId },
        select: {
          targetType: true,
          targetId: true,
          rating: true,
          text: true,
          createdAt: true,
          _count: { select: { revisions: true } },
          votes: { select: { value: true } },
        },
      }),
      this.prisma.comment.findMany({
        where: { authorId: userId, deletedAt: null },
        select: { parentId: true, spoilerTag: true, createdAt: true },
      }),
      this.prisma.commentReaction.count({ where: { userId } }),
      this.prisma.commentReaction.count({
        where: { comment: { authorId: userId } },
      }),
      // Two counts, not a row per list.
      this.prisma.list.groupBy({
        by: ["visibility"],
        where: { userId },
        _count: { _all: true },
      }),
      this.prisma.follow.findMany({
        where: {
          followeeId: userId,
          status: "ACCEPTED",
          createdAt: { gte: twelveMonthsAgo },
        },
        select: { followerId: true, createdAt: true },
      }),
    ]);

    const communityRatings = await this.fetchCommunityRatings(userId, reviews);
    const votesUp = reviews.map(
      (r) => r.votes.filter((v) => v.value === "UP").length,
    );

    const viewerFollowsIds = await this.fetchFollowedBackIds(
      userId,
      newFollowers.map((f) => f.followerId),
    );

    const socialActivityDates = [
      ...reviews.map((r) => r.createdAt),
      ...comments.map((c) => c.createdAt),
    ];

    return {
      reviewsWritten: reviews.length,
      avgReviewLength: computeAvgReviewLength(reviews.map((r) => r.text)),
      ratingVsCommunity: computeRatingVsCommunity(
        reviews.map((r) => ({
          yourRating: r.rating,
          otherRatings:
            communityRatings.get(`${r.targetType}:${r.targetId}`) ?? [],
        })),
      ),
      commentsWritten: comments.length,
      rootCommentsCount: comments.filter((c) => c.parentId === null).length,
      replyCommentsCount: comments.filter((c) => c.parentId !== null).length,
      spoilerCommentRatio: computeSpoilerRatio(comments),
      reviewRevisionsCount: reviews.reduce(
        (sum, r) => sum + r._count.revisions,
        0,
      ),
      helpfulVotesReceived: votesUp.reduce((sum, n) => sum + n, 0),
      mostVotedReviewVotes: votesUp.length > 0 ? Math.max(...votesUp) : null,
      reactionsGiven,
      reactionsReceived,
      listsWritten: sumCounts(lists),
      listsPublicCount: sumCounts(
        lists.filter((l) => l.visibility === "PUBLIC"),
      ),
      newFollowersByMonth: computeMonthlyCounts(
        newFollowers.map((f) => f.createdAt),
        12,
        now,
      ),
      followerReciprocityRate: computeReciprocityRate(
        newFollowers.map((f) => f.followerId),
        viewerFollowsIds,
      ),
      socialActivityByMonth: computeMonthlyCounts(socialActivityDates, 12, now),
      contributionStreakDays: computeStreak(socialActivityDates, now),
    };
  }

  /** Which of `candidateIds` the viewer follows back (accepted), for reciprocity. */
  private async fetchFollowedBackIds(
    userId: string,
    candidateIds: string[],
  ): Promise<Set<string>> {
    if (candidateIds.length === 0) return new Set();

    const rows = await this.prisma.follow.findMany({
      where: {
        followerId: userId,
        followeeId: { in: candidateIds },
        status: "ACCEPTED",
      },
      select: { followeeId: true },
    });

    return new Set(rows.map((f) => f.followeeId));
  }

  // Other users' ratings on the same works the viewer reviewed, grouped by
  // "targetType:targetId" — grouped per targetType since Prisma can't filter
  // a compound (targetType, targetId) pair list in one `in` clause.
  private async fetchCommunityRatings(
    userId: string,
    reviews: { targetType: string; targetId: string }[],
  ): Promise<Map<string, number[]>> {
    const idsByType = new Map<string, string[]>();

    for (const r of reviews) {
      const arr = idsByType.get(r.targetType) ?? [];
      arr.push(r.targetId);
      idsByType.set(r.targetType, arr);
    }

    const result = new Map<string, number[]>();

    await Promise.all(
      [...idsByType.entries()].map(async ([targetType, targetIds]) => {
        const rows = await this.prisma.review.findMany({
          where: {
            targetType: targetType as WorkTargetType,
            targetId: { in: targetIds },
            userId: { not: userId },
          },
          select: { targetId: true, rating: true },
        });

        for (const row of rows) {
          const key = `${targetType}:${row.targetId}`;
          const arr = result.get(key) ?? [];
          arr.push(row.rating);
          result.set(key, arr);
        }
      }),
    );

    return result;
  }
}

/** Totals a Prisma groupBy result's `_count._all` buckets. */
function sumCounts(groups: { _count: { _all: number } }[]): number {
  return groups.reduce((sum, g) => sum + g._count._all, 0);
}
