import type {
  StatsDomain,
  StatsWindow,
  WatchStaleness,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import { isSessionPaused } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import { DomainRegistry } from "../library/domain-registry";
import { lastListensOfWaitingShows } from "../podcasts/podcast-backlog.queries";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import {
  mostListenedShows,
  podcastListensByMonth,
  podcastListenTotals,
} from "../podcasts/podcast-listens.queries";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import { DomainGateService } from "../users/domain-gate.service";
import type { LibraryRow } from "../work/domain-adapter";
import { itemHref } from "../work/item-href.util";
import { AdvancedStatsHolder } from "./advanced-stats.holder";
import {
  EMPTY_BOOK_ADVANCED,
  EMPTY_GAME_ADVANCED,
  EMPTY_MUSIC_ADVANCED,
  EMPTY_PODCAST_ADVANCED,
  EMPTY_SOCIAL_STATS,
  emptyOverviewAdvanced,
  emptyPodcastTemporal,
} from "./advanced-stats.source";
import { sumStatusBreakdowns } from "./cross-domain-totals.util";
import { decadeOf } from "./decade.util";
import type { ActivityDayResponseDto } from "./dto/activity-day-response.dto";
import type { BookStatsResponseDto } from "./dto/book-stats-response.dto";
import type { DomainStatusBreakdownResponseDto } from "./dto/domain-status-breakdown-response.dto";
import type { GameStatsResponseDto } from "./dto/game-stats-response.dto";
import type { MusicStatsResponseDto } from "./dto/music-stats-response.dto";
import type {
  PodcastStatsResponseDto,
  PodcastTemporalResponseDto,
} from "./dto/podcast-stats-response.dto";
import type {
  MonthCountResponseDto,
  SocialStatsResponseDto,
} from "./dto/social-stats-response.dto";
import type { StatsOverviewResponseDto } from "./dto/stats-overview-response.dto";
import type { StatsWorkResponseDto } from "./dto/stats-work-response.dto";
import { filterEnabledDomains } from "./enabled-domains.util";
import { computeAverageRating } from "./rating-distribution.util";
import { countByBucket } from "./status-bucket.util";
import { classifyStaleness } from "./video-stats.util";
import { monthKey } from "./video-temporal.util";

/**
 * Whether a work belongs to the clicked bar. Exactly one of `rating`/`decade`
 * is set (the controller rejects both), so the two branches never overlap.
 */
function matchesFilter(
  filter: { rating?: number; decade?: number },
  rating: number | null,
  releaseDate: Date | null,
): boolean {
  if (filter.rating !== undefined) {
    return rating !== null && Math.round(rating) === filter.rating;
  }

  if (filter.decade !== undefined) {
    return releaseDate !== null && decadeOf(releaseDate) === filter.decade;
  }

  return false;
}

const TOP_SHOWS = 10;

@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
    private readonly domainGate: DomainGateService,
    private readonly registry: DomainRegistry,
    private readonly advanced: AdvancedStatsHolder,
  ) {}

  async getOverview(
    userId: string,
    requested: StatsDomain | "ALL",
    premium: boolean,
  ): Promise<StatsOverviewResponseDto> {
    const domains = await this.resolveDomains(userId, requested);
    const rows = await this.fetchRows(userId, domains);

    const breakdowns: DomainStatusBreakdownResponseDto[] = domains.map(
      (domain) => {
        const domainRows = rows.get(domain) ?? [];
        return {
          domain,
          total: domainRows.length,
          favorites: domainRows.filter((r) => r.favorite).length,
          byStatus: countByBucket(domainRows.map((r) => r.bucket)),
        };
      },
    );

    const { total, favorites, byStatus } = sumStatusBreakdowns(breakdowns);
    const doneCount = byStatus.find((b) => b.bucket === "DONE")?.count ?? 0;
    const droppedCount =
      byStatus.find((b) => b.bucket === "DROPPED")?.count ?? 0;

    const allRows = domains.flatMap((d) => rows.get(d) ?? []);
    const ratings = await this.ratingsFor(userId, domains, rows);
    const advanced = premium
      ? this.advanced.source?.overview({ ratings, rows: allRows })
      : null;

    return {
      domain: requested,
      breakdowns,
      total,
      favorites,
      completionRate: total > 0 ? doneCount / total : 0,
      abandonRate: total > 0 ? droppedCount / total : 0,
      ratedCount: ratings.length,
      ratingRate: total > 0 ? ratings.length / total : 0,
      averageRating: computeAverageRating(ratings),
      ...(advanced ?? emptyOverviewAdvanced()),
    };
  }

  async getWorks(
    userId: string,
    requested: StatsDomain | "ALL",
    filter: { rating?: number; decade?: number },
  ): Promise<StatsWorkResponseDto[]> {
    const domains = await this.resolveDomains(userId, requested);
    const rows = await this.fetchRows(userId, domains);

    const results: StatsWorkResponseDto[] = [];

    for (const domain of domains) {
      const domainRows = rows.get(domain) ?? [];
      const ratingMap = await this.ratings.getRatings(
        userId,
        this.registry.get(domain).reviewTargetType,
        domainRows.map((r) => r.itemId),
      );

      for (const r of domainRows) {
        const rating = ratingMap.get(r.itemId) ?? null;

        if (matchesFilter(filter, rating, r.releaseDate)) {
          results.push({
            domain,
            title: r.title,
            imageUrl: r.imageUrl,
            rating,
            href: r.href,
          });
        }
      }
    }

    return results;
  }

  /** Intersects the user's enabled domains with the requested filter. */
  private async resolveDomains(
    userId: string,
    requested: StatsDomain | "ALL",
  ): Promise<StatsDomain[]> {
    const enabledDomains = await this.domainGate.getEnabledDomains(userId);
    return filterEnabledDomains(requested, enabledDomains);
  }

  private async ratingsFor(
    userId: string,
    domains: StatsDomain[],
    rows: Map<StatsDomain, LibraryRow[]>,
  ): Promise<number[]> {
    const perDomain = await Promise.all(
      domains.map(async (domain) => {
        const domainRows = rows.get(domain) ?? [];
        const map = await this.ratings.getRatings(
          userId,
          this.registry.get(domain).reviewTargetType,
          domainRows.map((r) => r.itemId),
        );
        return [...map.values()];
      }),
    );
    return perDomain.flat();
  }

  private async fetchRows(
    userId: string,
    domains: StatsDomain[],
  ): Promise<Map<StatsDomain, LibraryRow[]>> {
    const rows = await Promise.all(
      domains.map(async (domain): Promise<[StatsDomain, LibraryRow[]]> => [
        domain,
        await this.registry.get(domain).libraryRows(userId),
      ]),
    );
    return new Map(rows);
  }

  /** The last 365 days, day by day; empty without the advanced statistics. */
  async getActivityYear(
    userId: string,
    requested: StatsDomain | "ALL",
    premium: boolean,
  ): Promise<ActivityDayResponseDto[]> {
    if (!premium) return [];
    const domains = await this.resolveDomains(userId, requested);
    return (await this.advanced.source?.activityYear(userId, domains)) ?? [];
  }

  async getGameStats(
    userId: string,
    premium: boolean,
  ): Promise<GameStatsResponseDto> {
    const [entries, replaysCount] = await Promise.all([
      this.prisma.gameEntry.findMany({
        where: { userId },
        select: {
          status: true,
          playtimeMinutes: true,
          platform: true,
          sessions: {
            orderBy: { occurredAt: "desc" },
            take: 1,
            select: { occurredAt: true },
          },
          gameItem: {
            select: {
              id: true,
              title: true,
              genres: true,
              platforms: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      }),
      this.prisma.gamePlaythrough.count({
        where: {
          gameEntry: { userId },
          status: "COMPLETED",
          number: { gt: 1 },
        },
      }),
    ]);

    const completed = entries.filter((e) => e.status === "COMPLETED");
    const totalPlaytimeMinutes = entries.reduce(
      (sum, e) => sum + e.playtimeMinutes,
      0,
    );
    const advanced = premium
      ? await this.advanced.source?.games(userId, {
          entries: entries.map((e) => ({
            itemId: e.gameItem.id,
            title: e.gameItem.title,
            href: itemHref("GAMES", e.gameItem),
            playtimeMinutes: e.playtimeMinutes,
            genres: e.gameItem.genres,
            // Where it's played, once the player says; until then, every
            // platform it's out on.
            platforms: e.platform ? [e.platform] : e.gameItem.platforms,
          })),
        })
      : null;

    return {
      totalPlaytimeMinutes,
      avgPlaytimePerCompletedMinutes:
        completed.length > 0
          ? Math.round(
              completed.reduce((sum, e) => sum + e.playtimeMinutes, 0) /
                completed.length,
            )
          : null,
      neverLaunchedCount: entries.filter((e) => e.playtimeMinutes === 0).length,
      pausedInProgressCount: entries.filter((entry) =>
        isSessionPaused(
          {
            status: entry.status,
            lastSessionAt: entry.sessions[0]?.occurredAt ?? null,
          },
          "PLAYING",
        ),
      ).length,
      replaysCount,
      ...(advanced ?? EMPTY_GAME_ADVANCED),
    };
  }

  async getBookStats(
    userId: string,
    premium: boolean,
  ): Promise<BookStatsResponseDto> {
    const [entries, rereadsCount] = await Promise.all([
      this.prisma.bookEntry.findMany({
        where: { userId },
        select: {
          status: true,
          currentPage: true,
          sessions: {
            orderBy: { occurredAt: "desc" },
            take: 1,
            select: { occurredAt: true },
          },
          bookItem: {
            select: {
              title: true,
              authors: true,
              pageCount: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      }),
      this.prisma.bookReading.count({
        where: {
          bookEntry: { userId },
          status: "COMPLETED",
          number: { gt: 1 },
        },
      }),
    ]);

    const read = entries.filter((e) => e.status === "READ");
    const reading = entries.filter((e) => e.status === "READING");

    const pagesRead =
      read.reduce(
        (sum, e) => sum + (e.bookItem.pageCount ?? e.currentPage),
        0,
      ) + reading.reduce((sum, e) => sum + e.currentPage, 0);

    const readPageCounts = read.flatMap((e) =>
      e.bookItem.pageCount !== null && e.bookItem.pageCount > 0
        ? [e.bookItem.pageCount]
        : [],
    );

    const pausedInProgressCount = reading.filter((entry) =>
      isSessionPaused(
        {
          status: entry.status,
          lastSessionAt: entry.sessions[0]?.occurredAt ?? null,
        },
        "READING",
      ),
    ).length;

    const advanced = premium
      ? this.advanced.source?.books({
          entries: entries.map((e) => ({
            status: e.status,
            title: e.bookItem.title,
            href: itemHref("BOOKS", e.bookItem),
            pageCount: e.bookItem.pageCount,
            authors: e.bookItem.authors,
          })),
        })
      : null;

    return {
      pagesRead,
      avgPagesPerRead:
        readPageCounts.length > 0
          ? Math.round(
              readPageCounts.reduce((sum, pages) => sum + pages, 0) /
                readPageCounts.length,
            )
          : null,
      rereadsCount,
      pausedInProgressCount,
      ...(advanced ?? EMPTY_BOOK_ADVANCED),
    };
  }

  async getMusicStats(
    userId: string,
    premium: boolean,
  ): Promise<MusicStatsResponseDto> {
    const entries = await this.prisma.musicEntry.findMany({
      where: { userId },
      select: {
        status: true,
        finishedAt: true,
        relistens: { select: { finishedAt: true } },
        musicItem: {
          select: {
            title: true,
            artists: true,
            trackCount: true,
            runtimeMin: true,
            albumType: true,
          },
        },
      },
    });

    // A listen is a LISTENED album's first listen, then each relisten.
    const listened = entries.filter((e) => e.status === "LISTENED");
    const listenDurationMin = listened.reduce(
      (sum, e) =>
        sum + (e.musicItem.runtimeMin ?? 0) * (1 + e.relistens.length),
      0,
    );
    const listenDates = listened.flatMap((e) => [
      ...(e.finishedAt ? [e.finishedAt] : []),
      ...e.relistens.map((r) => r.finishedAt),
    ]);
    const totalTracks = entries.reduce(
      (sum, e) => sum + (e.musicItem.trackCount ?? 0),
      0,
    );
    const advanced = premium
      ? this.advanced.source?.music({
          entries: entries.map((e) => ({
            title: e.musicItem.title,
            artists: e.musicItem.artists,
            albumType: e.musicItem.albumType,
            listened: e.status === "LISTENED",
            relistens: e.status === "LISTENED" ? e.relistens.length : 0,
          })),
        })
      : null;

    return {
      listenDurationMin,
      listensByMonth: countByMonth(listenDates),
      totalTracks,
      distinctArtistsCount: new Set(entries.flatMap((e) => e.musicItem.artists))
        .size,
      ...(advanced ?? EMPTY_MUSIC_ADVANCED),
    };
  }

  async getPodcastStats(
    userId: string,
    premium: boolean,
  ): Promise<PodcastStatsResponseDto> {
    const [totals, listensByMonth, shows] = await Promise.all([
      podcastListenTotals(this.prisma, userId, null),
      podcastListensByMonth(this.prisma, userId),
      mostListenedShows(this.prisma, userId, TOP_SHOWS),
    ]);
    const titles = await this.registry
      .get(Domain.PODCASTS)
      .itemTitles(shows.map((show) => show.itemId));
    const advanced = premium
      ? await this.advanced.source?.podcasts(
          userId,
          (await this.dormantShows(userId)).map((show) => show.staleness),
        )
      : null;

    return {
      episodesListened: totals.listens,
      listenDurationMin: Math.round(totals.seconds / 60),
      timedListens: totals.timedListens,
      listensByMonth,
      topShows: shows.map((show) => ({
        title: titles.get(show.itemId)!,
        durationMin: Math.round(show.seconds / 60),
        episodes: show.listens,
      })),
      ...(advanced ?? EMPTY_PODCAST_ADVANCED),
    };
  }

  /** The shows behind the paused or ghost count, their cover and rating along. */
  async getDormantShows(
    userId: string,
    kind: WatchStaleness,
  ): Promise<StatsWorkResponseDto[]> {
    const itemIds = (await this.dormantShows(userId))
      .filter((show) => show.staleness === kind)
      .map((show) => show.itemId);
    const [items, ratings] = await Promise.all([
      this.prisma.podcastItem.findMany({
        where: { id: { in: itemIds } },
        orderBy: { title: "asc" },
        include: { externalIds: true },
      }),
      this.ratings.getRatings(userId, "PODCAST", itemIds),
    ]);
    return items.map((item) => ({
      domain: Domain.PODCASTS,
      title: item.title,
      imageUrl: podcastCoverUrl(item.coverUrl),
      rating: ratings.get(item.id) ?? null,
      href: itemHref("PODCASTS", item),
    }));
  }

  /** Followed shows left aside with episodes waiting, as a series is. */
  private async dormantShows(
    userId: string,
  ): Promise<{ itemId: string; staleness: WatchStaleness }[]> {
    const shows = await lastListensOfWaitingShows(this.prisma, userId);
    return shows.flatMap(({ itemId, lastListenedAt }) => {
      const staleness = lastListenedAt && classifyStaleness(lastListenedAt);
      return staleness ? [{ itemId, staleness }] : [];
    });
  }

  /** Entirely advanced, like the video timelines. */
  async getPodcastTemporal(
    userId: string,
    period: StatsWindow,
    premium: boolean,
  ): Promise<PodcastTemporalResponseDto> {
    const advanced = premium
      ? await this.advanced.source?.podcastTemporal(userId, period)
      : null;
    return advanced ?? emptyPodcastTemporal();
  }

  /**
   * Entirely advanced, like the video timelines. The controller gates this
   * section with SOCIAL_ENABLED. Stats are self-only.
   */
  async getSocialStats(
    userId: string,
    premium: boolean,
  ): Promise<SocialStatsResponseDto> {
    const advanced = premium
      ? await this.advanced.source?.social(userId)
      : null;
    return advanced ?? EMPTY_SOCIAL_STATS;
  }
}

/** Dates counted per UTC month, ascending, only months with one. */
function countByMonth(dates: Date[]): MonthCountResponseDto[] {
  const counts = new Map<string, number>();

  for (const date of dates) {
    const month = monthKey(date);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }

  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));
}
