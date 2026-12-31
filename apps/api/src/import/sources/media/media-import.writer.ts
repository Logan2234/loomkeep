import type {
  CatalogSource,
  EntryStatus,
  MediaType,
} from "@loomkeep/shared/enums";
import { WorkTargetType } from "@loomkeep/shared/enums";
import type { ExternalSource as DbExternalSource } from "@prisma/client";
import { airedWhere } from "../../../media/airing-status.util";
import { MediaEntryImportWriter } from "../../../media/media-entry-import.writer";
import { MediaItemService } from "../../../media/media-item.service";
import { assertMediaReleased } from "../../../media/movie-release.util";
import { announcedEpisodes, entryStatus } from "../../../media/status.util";
import { PrismaService } from "../../../prisma/prisma.service";
import {
  entryStatusFromProgress,
  furthestStatus,
} from "../../entry-status.util";
import { ImportReviewWriter } from "../../import-review.writer";
import type { ImportMovie, ImportShow } from "../../media-import-model";
import { isUnreleasedError } from "../../unreleased.util";

/** No one rewatches an episode more than this; anything above is corrupt input. */
const MAX_WATCHES_PER_EPISODE = 100;

/** A catalogue match resolved to its required media type, ready to write. */
export type ResolvedMatch = {
  source: CatalogSource;
  sourceId: string;
  type: MediaType;
};

/** Season/episode listing reduced to what episode matching needs. */
interface EpisodeIndex {
  mediaItemId: string;
  /** "season|episode" → persisted episode id. */
  byKey: Map<string, string>;
  /** Total episodes outside season 0 — the denominator for completion. */
  totalRegular: number;
}

/** Running tallies a commit turns into the report tiles. */
export interface CommitTally {
  showsImported: number;
  showsWatchlist: number;
  episodesCreated: number;
  moviesImported: number;
  moviesWatchlist: number;
  listsCreated: number;
  /** Films a list left out past LIST_LIMITS.items. */
  listItemsOverLimit: number;
}

/**
 * Writes one resolved title of a media import: its entry, its watches and its
 * ratings, merged with what the library already holds.
 */
export class MediaImportWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaItemService: MediaItemService,
    private readonly reviewWriter: ImportReviewWriter,
    private readonly entries: MediaEntryImportWriter,
  ) {}

  async writeShow(
    userId: string,
    show: ImportShow,
    match: ResolvedMatch,
    tally: CommitTally,
  ): Promise<void> {
    if (show.episodes.length === 0) {
      const media = await this.mediaItemService.upsertFromSource(
        match.source,
        match.sourceId,
        match.type,
      );
      const status = await this.upsertSeriesEntry(
        userId,
        match.source,
        match.sourceId,
        match.type,
        show.status ?? "PLANNED",
        show,
      );

      if (show.watchAllAired && status === "COMPLETED") {
        await this.watchAiredEpisodes(userId, media.id);
        await this.entries.recordSeriesFinishes(userId, media.id);
      }

      await this.writeSeasonAndEpisodeRatings(userId, media.id, show);
      if (status === "PLANNED") tally.showsWatchlist++;
      else tally.showsImported++;
      return;
    }

    const index = await this.persistSeriesIndex(
      match.source,
      match.sourceId,
      match.type,
    );

    const watches: {
      episodeId: string;
      count: number;
      watchedAt: Date | null;
    }[] = [];
    const ratings: { episodeId: string; rating: number }[] = [];

    for (const ep of show.episodes) {
      const episodeId = index.byKey.get(`${ep.season}|${ep.episode}`);
      if (episodeId === undefined) continue; // numbering gap — no target
      // One row per watch: an export claiming millions (a corrupt or forged
      // TV Time `cpt`) would otherwise be allocated in full and take the API down.
      watches.push({
        episodeId,
        count: Math.min(ep.totalWatches, MAX_WATCHES_PER_EPISODE),
        watchedAt: ep.watchedAt,
      });

      if (ep.rating !== null && ep.rating !== undefined) {
        ratings.push({ episodeId, rating: ep.rating });
      }
    }

    const added = await this.entries.addSeriesWatches(userId, watches);
    tally.episodesCreated += added;
    await this.writeEpisodeRatings(userId, ratings);

    // Progress counts every watch the user has, not only this run's: a
    // source rating a few episodes of a series already finished here must
    // not make it "watching" again.
    const watchedRegular = await this.prisma.episodeWatch.findMany({
      where: {
        userId,
        episode: {
          season: { mediaItemId: index.mediaItemId, number: { gt: 0 } },
        },
      },
      distinct: ["episodeId"],
      select: { episodeId: true },
    });
    const status = await this.upsertSeriesEntry(
      userId,
      match.source,
      match.sourceId,
      match.type,
      show.status ??
        entryStatusFromProgress(watchedRegular.length, index.totalRegular),
      show,
    );

    if (added > 0) {
      await this.entries.recordSeriesFinishes(userId, index.mediaItemId);
    }

    await this.writeSeasonAndEpisodeRatings(userId, index.mediaItemId, show);
    if (status === "PLANNED") tally.showsWatchlist++;
    else tally.showsImported++;
  }

  /** One undated watch of every aired episode outside the specials. */
  private async watchAiredEpisodes(
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const aired = await this.prisma.episode.findMany({
      where: {
        season: { mediaItemId, number: { gt: 0 } },
        ...airedWhere(),
      },
      select: { id: true },
    });
    await this.entries.watchEpisodesOnce(
      userId,
      aired.map((episode) => episode.id),
    );
  }

  /**
   * Ratings that ride on no watch: a season's, and an episode's the user
   * rated without watching. Each lands on the catalogue's season or episode
   * of that number, if it has one.
   */
  private async writeSeasonAndEpisodeRatings(
    userId: string,
    mediaItemId: string,
    show: ImportShow,
  ): Promise<void> {
    if (!show.seasonRatings?.length && !show.episodeRatings?.length) return;

    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId },
      select: {
        id: true,
        number: true,
        episodes: { select: { id: true, number: true } },
      },
    });

    for (const { season, rating } of show.seasonRatings ?? []) {
      const target = seasons.find((s) => s.number === season);
      if (!target) continue;
      await this.reviewWriter.write(
        userId,
        WorkTargetType.SEASON,
        target.id,
        rating,
      );
    }

    for (const { season, episode, rating } of show.episodeRatings ?? []) {
      const target = seasons
        .find((s) => s.number === season)
        ?.episodes.find((e) => e.number === episode);
      if (!target) continue;
      await this.reviewWriter.write(
        userId,
        WorkTargetType.EPISODE,
        target.id,
        rating,
      );
    }
  }

  async writeMovie(
    userId: string,
    movie: ImportMovie,
    match: ResolvedMatch,
    tally: CommitTally,
  ): Promise<void> {
    const media = await this.mediaItemService.upsertFromSource(
      match.source,
      match.sourceId,
      match.type,
    );
    // A film TMDB still lists as upcoming (seen at a festival, say) cannot be
    // completed here yet: it is followed instead, without dates or rating.
    const watched = movie.watched && (await this.isReleased(media.id));
    // A movie is a single sitting — start and finish share the same instant.
    const watchedAt = watched ? movie.watchedAt : null;
    const existing = await this.entries.findForMerge(userId, media.id);
    const status = furthestStatus(
      existing?.status ?? null,
      movie.status ?? (watched ? "COMPLETED" : "PLANNED"),
    );
    // Only ever turns favorite ON — an importer never has grounds to unset
    // something the user set manually in the app.
    const favorite = movie.favorite === true;
    const entry = await this.entries.mergeMovie(userId, media.id, existing, {
      status,
      watchedAt,
      favorite,
      notes: movie.notes,
      addedAt: movie.addedAt,
    });

    if (watched && movie.rewatchedAt.length > 0) {
      await this.recordMovieReplays(entry.id, movie.rewatchedAt);
    }

    // Kept on a film still to watch too: a source can rate without a watch
    // (Trakt). An upcoming film refuses it, and writeRating skips it then.
    await this.reviewWriter.write(
      userId,
      WorkTargetType.MEDIA,
      media.id,
      movie.rating,
      movie.review,
    );

    if (status === "PLANNED") tally.moviesWatchlist++;
    else tally.moviesImported++;
  }

  /**
   * A rated episode keeps its own rating, apart from the show's
   * (WorkTargetType.EPISODE). The ones already rated here are read at once,
   * not one lookup per episode.
   */
  private async writeEpisodeRatings(
    userId: string,
    ratings: { episodeId: string; rating: number }[],
  ): Promise<void> {
    if (ratings.length === 0) return;

    const rated = new Set(
      (
        await this.prisma.review.findMany({
          where: {
            userId,
            targetType: WorkTargetType.EPISODE,
            targetId: { in: ratings.map((r) => r.episodeId) },
          },
          select: { targetId: true },
        })
      ).map((review) => review.targetId),
    );

    for (const { episodeId, rating } of ratings) {
      if (rated.has(episodeId)) continue;
      rated.add(episodeId);

      await this.reviewWriter.rate(
        userId,
        WorkTargetType.EPISODE,
        episodeId,
        rating,
      );
    }
  }

  /** Whether the title is out, by the same rule the library enforces. */
  private async isReleased(mediaItemId: string): Promise<boolean> {
    try {
      await assertMediaReleased(this.prisma, mediaItemId);
      return true;
    } catch (error) {
      if (isUnreleasedError(error)) return false;
      throw error;
    }
  }

  private async recordMovieReplays(
    mediaEntryId: string,
    dates: Date[],
  ): Promise<void> {
    await this.entries.addMovieReplays(mediaEntryId, dates);
  }

  /** Persist the series (on-demand cache) and index its stored episodes. */
  private async persistSeriesIndex(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
  ): Promise<EpisodeIndex> {
    const media = await this.mediaItemService.upsertFromSource(
      source,
      sourceId,
      type,
    );
    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId: media.id },
      include: { episodes: { select: { id: true, number: true } } },
    });

    const byKey = new Map<string, string>();
    let totalRegular = 0;

    for (const season of seasons) {
      for (const episode of season.episodes) {
        byKey.set(`${season.number}|${episode.number}`, episode.id);
        if (season.number > 0) totalRegular++;
      }
    }

    return { mediaItemId: media.id, byKey, totalRegular };
  }

  private async upsertSeriesEntry(
    userId: string,
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
    incoming: EntryStatus,
    show: ImportShow,
  ): Promise<EntryStatus> {
    const ref = await this.prisma.mediaExternalId.findUnique({
      where: {
        source_externalId_type: {
          source: source as DbExternalSource,
          externalId: sourceId,
          type,
        },
      },
    });
    if (!ref) return incoming; // upsertFromSource ran just before, so this always exists.

    const existing = await this.entries.findForMerge(userId, ref.mediaItemId);
    // The status the library shows: a series' stored one stays PLANNED
    // whatever was watched, and a dropped row would undo a finished show.
    const status = furthestStatus(
      existing &&
        entryStatus(
          existing,
          await announcedEpisodes(this.prisma, userId, [ref.mediaItemId]),
        ),
      incoming,
    );
    const inferredWindow = watchWindow(show, status === "COMPLETED");
    const startedAt = show.startedAt ?? inferredWindow.startedAt;
    const finishedAt = show.finishedAt ?? inferredWindow.finishedAt;
    // Only ever turns favorite ON — an importer never has grounds to unset
    // something the user set manually in the app.
    const favorite = show.favorite === true;
    await this.entries.mergeSeries(userId, ref.mediaItemId, existing, {
      // Never stored: it follows from the rewatch, which an import leaves.
      status: status === "REWATCHING" ? "COMPLETED" : status,
      startedAt,
      finishedAt,
      favorite,
      notes: show.notes,
      ownershipStatus: show.ownershipStatus,
      ownershipSource: show.ownershipSource,
      addedAt: show.addedAt,
    });

    await this.reviewWriter.write(
      userId,
      WorkTargetType.MEDIA,
      ref.mediaItemId,
      show.rating,
      show.review,
    );
    return status;
  }
}

/** Earliest and latest watch dates; finishedAt only makes sense when complete. */
function watchWindow(
  show: ImportShow,
  completed: boolean,
): { startedAt: Date | null; finishedAt: Date | null } {
  const dates = show.episodes
    .map((e) => e.watchedAt)
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  if (dates.length === 0) return { startedAt: null, finishedAt: null };
  return {
    startedAt: dates[0],
    finishedAt: completed ? dates[dates.length - 1] : null,
  };
}
