import {
  type StatsWindow,
  type WatchStaleness,
} from "@loomkeep/shared/contracts";
import type { MediaType } from "@loomkeep/shared/enums";
import { episodeRuntimeFor, runtimeFor } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import {
  LOCALIZED_TITLE_SELECT,
  localizedTitle,
} from "../media/media-title.queries";
import {
  materializedStatus,
  withEpisodeLeftToWatch,
} from "../media/status.util";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import { itemHref } from "../work/item-href.util";
import { AdvancedStatsHolder } from "./advanced-stats.holder";
import {
  EMPTY_VIDEO_ADVANCED,
  emptyVideoTemporal,
} from "./advanced-stats.source";
import type { StatsWorkResponseDto } from "./dto/stats-work-response.dto";
import type { VideoStatsResponseDto } from "./dto/video-stats-response.dto";
import type { VideoTemporalResponseDto } from "./dto/video-temporal-response.dto";
import {
  classifyStaleness,
  computeTypeSplit,
  countCompletedSeasons,
  lastWatchedPerMediaItem,
  type TypeSplitInput,
} from "./video-stats.util";

/** A member's films, series and anime in figures. */
@Injectable()
export class VideoStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
    private readonly advanced: AdvancedStatsHolder,
  ) {}

  async getVideoStats(
    userId: string,
    premium: boolean,
  ): Promise<VideoStatsResponseDto> {
    const [entries, watches] = await Promise.all([
      this.prisma.mediaEntry.findMany({
        where: { userId },
        select: {
          status: true,
          user: { select: { locale: true } },
          mediaItem: {
            select: {
              id: true,
              ...LOCALIZED_TITLE_SELECT,
              type: true,
              runtimeMin: true,
              genres: true,
              originCountries: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
          _count: { select: { replays: true } },
        },
      }),
      this.prisma.episodeWatch.findMany({
        // Season 0 (TMDB specials) never counts towards progression, so it
        // is excluded here rather than loaded and dropped in memory.
        where: { userId, episode: { season: { number: { not: 0 } } } },
        select: {
          watchedAt: true,
          episode: {
            select: {
              id: true,
              seasonId: true,
              runtimeMin: true,
              season: {
                select: {
                  mediaItemId: true,
                  mediaItem: {
                    select: {
                      type: true,
                      genres: true,
                      runtimeMin: true,
                      originCountries: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const regularWatches = watches.map((w) => {
      const mi = w.episode.season.mediaItem;
      return {
        ...w,
        minutes: episodeRuntimeFor(
          mi.type,
          w.episode.runtimeMin,
          mi.runtimeMin,
        ),
      };
    });
    const typeSplitRows: TypeSplitInput[] = [];
    let episodeMinutes = 0;

    for (const w of regularWatches) {
      episodeMinutes += w.minutes;
      typeSplitRows.push({
        type: w.episode.season.mediaItem.type,
        minutes: w.minutes,
      });
    }

    const completedMovies = entries.filter(
      (e) => e.status === "COMPLETED" && e.mediaItem.type === "MOVIE",
    );
    let movieMinutes = 0;

    for (const m of completedMovies) {
      const minutes = runtimeFor("MOVIE", m.mediaItem.runtimeMin);
      // Rewatches count too, same as episodes' regularWatches above.
      const instances = 1 + m._count.replays;
      movieMinutes += minutes * instances;

      for (let i = 0; i < instances; i++) {
        typeSplitRows.push({ type: "MOVIE", minutes });
      }
    }

    // Distinct watched episode ids per season, to weigh against how many of
    // that season's episodes have aired so far ("à jour" = completed).
    const watchedEpisodesBySeason = new Map<string, Set<string>>();

    for (const w of regularWatches) {
      const set = watchedEpisodesBySeason.get(w.episode.seasonId) ?? new Set();
      set.add(w.episode.id);
      watchedEpisodesBySeason.set(w.episode.seasonId, set);
    }

    const seasonIds = [...watchedEpisodesBySeason.keys()];
    const seasons =
      seasonIds.length > 0
        ? await this.prisma.season.findMany({
            where: { id: { in: seasonIds } },
            select: {
              id: true,
              episodes: { select: { id: true, airDate: true } },
            },
          })
        : [];
    const now = new Date();
    const seasonProgress = seasons.map((s) => {
      const released = s.episodes.filter(
        (e) => e.airDate === null || e.airDate <= now,
      );
      return {
        totalEpisodes: released.length,
        watchedEpisodes: released.filter((e) =>
          watchedEpisodesBySeason.get(s.id)?.has(e.id),
        ).length,
      };
    });

    const advanced = premium
      ? await this.advanced.source?.video(userId, {
          episodeWatches: regularWatches.map((w) => ({
            watchedAt: w.watchedAt,
            genres: w.episode.season.mediaItem.genres,
            mediaItemId: w.episode.season.mediaItemId,
            originCountries: w.episode.season.mediaItem.originCountries,
            minutes: w.minutes,
          })),
          completedMovies: completedMovies.map((m) => ({
            mediaItemId: m.mediaItem.id,
            originCountries: m.mediaItem.originCountries,
            title: localizedTitle(m.mediaItem, m.user.locale),
            runtimeMin: m.mediaItem.runtimeMin,
            genres: m.mediaItem.genres,
            href: itemHref("MEDIA", m.mediaItem),
            viewings: 1 + m._count.replays,
          })),
        })
      : null;

    return {
      totalMinutes: episodeMinutes + movieMinutes,
      episodesWatched: regularWatches.length,
      seasonsCompleted: countCompletedSeasons(seasonProgress),
      typeSplit: computeTypeSplit(typeSplitRows),
      avgEpisodeRuntimeMin:
        regularWatches.length > 0
          ? Math.round(episodeMinutes / regularWatches.length)
          : null,
      ...(advanced ?? EMPTY_VIDEO_ADVANCED),
    };
  }

  async getVideoSeries(
    userId: string,
    kind: WatchStaleness,
  ): Promise<StatsWorkResponseDto[]> {
    const staleness = await this.fetchInProgressStaleness(userId);
    const matching = staleness.filter((s) => s.staleness === kind);
    const ratingMap = await this.ratings.getRatings(
      userId,
      "MEDIA",
      matching.map((s) => s.mediaItem.id),
    );

    return matching.map((s) => ({
      domain: "MEDIA",
      title: s.mediaItem.title,
      imageUrl: s.mediaItem.coverUrl,
      rating: ratingMap.get(s.mediaItem.id) ?? null,
      href: itemHref("MEDIA", s.mediaItem),
    }));
  }

  // WATCHING series/anime (movies have no "in progress"), paired with how
  // stale their last viewing is — only entries actually touched at least
  // once (a never-started show is neither paused nor a ghost). Public for
  // ee/stats, which counts the paused and ghost ones.
  async fetchInProgressStaleness(userId: string): Promise<
    {
      mediaItem: {
        id: string;
        title: string;
        coverUrl: string | null;
        type: MediaType;
        canonicalSource: string;
        externalIds: { source: string; externalId: string }[];
      };
      staleness: WatchStaleness;
    }[]
  > {
    // In progress the way the library derives it: a series' stored status
    // stays PLANNED however many episodes were ticked.
    const started = (
      await this.prisma.mediaEntry.findMany({
        where: {
          userId,
          status: { not: "DROPPED" },
          watchedEpisodes: { gt: 0 },
          mediaItem: { type: { in: ["SERIES", "ANIME"] } },
        },
        select: {
          status: true,
          watchedEpisodes: true,
          user: { select: { locale: true } },
          mediaItem: {
            select: {
              id: true,
              ...LOCALIZED_TITLE_SELECT,
              coverUrl: true,
              type: true,
              status: true,
              episodeCount: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      })
    ).filter((entry) => materializedStatus(entry) === "WATCHING");
    const leftToWatch = await withEpisodeLeftToWatch(
      this.prisma,
      userId,
      started.map((entry) => entry.mediaItem.id),
      new Date(),
    );
    const entries = started.filter((entry) =>
      leftToWatch.has(entry.mediaItem.id),
    );

    // Only series still in progress are ever looked up below, so the watch
    // history is scoped to those rather than loaded whole. Sequential instead
    // of parallel with the query above, which is what makes the scoping
    // possible — and the second query is now a fraction of its old size.
    const inProgressIds = entries.map((e) => e.mediaItem.id);
    const watches =
      inProgressIds.length > 0
        ? await this.prisma.episodeWatch.findMany({
            where: {
              userId,
              watchedAt: { not: null },
              episode: { season: { mediaItemId: { in: inProgressIds } } },
            },
            select: {
              watchedAt: true,
              episode: {
                select: { season: { select: { mediaItemId: true } } },
              },
            },
          })
        : [];

    const lastWatchedMap = lastWatchedPerMediaItem(
      watches.flatMap((w) =>
        w.watchedAt
          ? [
              {
                mediaItemId: w.episode.season.mediaItemId,
                watchedAt: w.watchedAt,
              },
            ]
          : [],
      ),
    );

    const result: {
      mediaItem: (typeof entries)[number]["mediaItem"];
      staleness: WatchStaleness;
    }[] = [];

    for (const e of entries) {
      const lastTouched = lastWatchedMap.get(e.mediaItem.id);
      if (!lastTouched) continue;
      const staleness = classifyStaleness(lastTouched);

      if (staleness) {
        const title = localizedTitle(e.mediaItem, e.user.locale);
        result.push({ mediaItem: { ...e.mediaItem, title }, staleness });
      }
    }

    return result;
  }

  /** Entirely advanced: computed by ee/stats, empty without it. */
  async getVideoTemporal(
    userId: string,
    period: StatsWindow,
    premium: boolean,
  ): Promise<VideoTemporalResponseDto> {
    const advanced = premium
      ? await this.advanced.source?.videoTemporal(userId, period)
      : null;
    return advanced ?? emptyVideoTemporal();
  }
}
