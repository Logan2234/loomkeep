import { ErrorCode } from "@loomkeep/shared/catalog";
import { MediaType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { EpisodeWatch, Prisma } from "@prisma/client";
import { lockFor } from "../common/advisory-lock.util";
import { AppException } from "../common/app.exception";
import { utcDateKey } from "../common/date.util";
import {
  isSeasonComplete,
  isSeriesComplete,
} from "../gamification/xp-verifiers";
import { PrismaService } from "../prisma/prisma.service";
import { WatchEpisodeDto } from "./dto/watch-episode.dto";

import { isAired } from "./airing-status.util";
import type { EntryEpisodesResponseResponseDto } from "./dto/entry-episodes-response.dto";
import type { EpisodeWatchResponseDto } from "./dto/episode-watch-response.dto";
import type {
  EpisodeWatchRestoreBodyDto,
  RemovedEpisodeWatchesResponseDto,
} from "./dto/episode-watches-batch.dto";
import { assertWatchDateNotFuture, inViewing } from "./media-entries.util";
import { MediaProgressService } from "./media-progress.service";
import {
  EpisodeLoggedEvent,
  EpisodeWatchesRemovedEvent,
  EpisodesWatchedEvent,
  SeasonCompletionSyncedEvent,
  SeasonFinishedEvent,
  SeriesCompletionSyncedEvent,
} from "./media.events";

/** How far apart two viewings of one episode are still the same tap sent twice. */
const REPLAY_WINDOW_MS = 10_000;

function toWatchDto(watch: EpisodeWatch): EpisodeWatchResponseDto {
  return {
    id: watch.id,
    episodeId: watch.episodeId,
    watchedAt: watch.watchedAt?.toISOString() ?? null,
  };
}

export function toRestoreBody(
  watch: Pick<EpisodeWatch, "episodeId" | "watchedAt">,
): EpisodeWatchRestoreBodyDto {
  return {
    episodeId: watch.episodeId,
    watchedAt: watch.watchedAt?.toISOString() ?? null,
  };
}

/**
 * Episode watches of a series or anime: one, a season, up to an episode, in
 * batches and undone, with the season, series and saga XP they earn.
 */
@Injectable()
export class MediaEpisodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
    private readonly progress: MediaProgressService,
  ) {}

  /** Tells gamification these watches are gone: their XP goes with them. */
  async publishWatchesRemoved(
    userId: string,
    watchIds: string[],
  ): Promise<void> {
    await this.eventBus.emitAsync(
      EpisodeWatchesRemovedEvent.NAME,
      new EpisodeWatchesRemovedEvent(userId, watchIds),
    );
  }

  /**
   * Every aired episode of every regular season watched (specials never count,
   * as for progress), in one pass: one read, one insert, one XP and progress
   * sync for the whole series. Going season by season through watchSeason()
   * repeated all of that per season, which made a bulk "completed" over a
   * selection of long series run past the proxy's timeout.
   */
  async watchAllAired(
    userId: string,
    mediaItemId: string,
    type: MediaType,
  ): Promise<boolean> {
    const episodes = await this.prisma.episode.findMany({
      where: { season: { mediaItemId, number: { gt: 0 } } },
      select: { id: true, airDate: true },
    });
    if (episodes.length === 0) return false;

    const episodeIds = episodes.map((episode) => episode.id);
    const previouslyWatchedIds = await this.progress.watchedEpisodeIds(userId, {
      episodeId: { in: episodeIds },
    });
    // Unreleased episodes (future airDate) are skipped, as watchSeason does.
    const now = new Date();
    const airedIds = episodes
      .filter((episode) => isAired(episode, now))
      .map((episode) => episode.id);

    await this.markWatchedIfNew(
      userId,
      airedIds,
      await this.progress.rewatchStartedAt(userId, mediaItemId),
    );
    await this.progress.syncFinishedAt(userId, mediaItemId, type);
    await this.progress.endFinishedRewatches(userId, [mediaItemId]);
    await this.publishFinishedSeasons(
      userId,
      mediaItemId,
      episodeIds,
      previouslyWatchedIds,
    );
    return true;
  }

  /**
   * Publishes every season, among the ones touched by `affectedEpisodeIds`,
   * that has just become fully watched and wasn't before this action (the
   * feed's SEASON_FINISHED post) — distinct from the work-level FINISHED
   * (`syncFinishedAt`), so a feed can tell "finished season 3" from
   * "finished the whole show". Season 0 (TMDB specials) is excluded,
   * matching `computeProgress`'s own exclusion.
   *
   * `previouslyWatchedIds` must cover every episode of every season
   * `affectedEpisodeIds` might touch (not just the acted-upon ones) — a
   * partial set would under-count an already-complete season as "newly"
   * finished.
   */
  async publishFinishedSeasons(
    userId: string,
    mediaItemId: string,
    affectedEpisodeIds: string[],
    previouslyWatchedIds: Set<string>,
  ): Promise<void> {
    if (affectedEpisodeIds.length === 0) return;

    const rawSeasons = await this.prisma.season.findMany({
      where: {
        mediaItemId,
        number: { gt: 0 },
        episodes: { some: { id: { in: affectedEpisodeIds } } },
      },
      select: { number: true, episodes: { select: { id: true } } },
    });
    // `?? []` tolerates a caller-narrowed select that doesn't happen to
    // include `episodes` — never the case for this query's own shape above,
    // but keeps this from throwing on a shared-mock testing setup.
    const seasons = rawSeasons.map((s) => ({
      number: s.number,
      episodes: s.episodes ?? [],
    }));
    if (seasons.length === 0) return;

    const nowWatchedIds = await this.progress.watchedEpisodeIds(userId, {
      episodeId: { in: seasons.flatMap((s) => s.episodes.map((e) => e.id)) },
    });

    for (const season of seasons) {
      if (season.episodes.length === 0) continue;

      const wasComplete = season.episodes.every((e) =>
        previouslyWatchedIds.has(e.id),
      );
      if (wasComplete) continue; // already emitted on an earlier watch

      const isComplete = season.episodes.every((e) => nowWatchedIds.has(e.id));
      if (!isComplete) continue;

      await this.eventBus.emitAsync(
        SeasonFinishedEvent.NAME,
        new SeasonFinishedEvent(userId, mediaItemId, season.number),
      );
    }
  }

  /** Persisted seasons/episodes of an entry's media, with the user's watch counts. */
  async getEntryEpisodes(
    userId: string,
    entryId: string,
  ): Promise<EntryEpisodesResponseResponseDto> {
    const entry = await this.progress.assertEntryOwnership(userId, entryId);

    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId: entry.mediaItemId },
      orderBy: { number: "asc" },
      include: {
        episodes: {
          orderBy: { number: "asc" },
          include: { watches: { where: { userId }, select: { id: true } } },
        },
      },
    });

    return {
      seasons: seasons.map((season) => ({
        id: season.id,
        number: season.number,
        title: season.title,
        episodes: season.episodes.map((episode) => ({
          id: episode.id,
          number: episode.number,
          title: episode.title,
          airDate: episode.airDate ? utcDateKey(episode.airDate) : null,
          watchCount: episode.watches.length,
        })),
      })),
    };
  }

  async watchEpisode(
    userId: string,
    episodeId: string,
    dto: WatchEpisodeDto,
  ): Promise<EpisodeWatchResponseDto> {
    const episode = await this.prisma.episode.findUnique({
      where: { id: episodeId },
      include: {
        season: {
          select: { mediaItemId: true, mediaItem: { select: { type: true } } },
        },
      },
    });

    if (!episode) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryEpisodeNotFound,
      );
    }

    await this.progress.assertMediaOwnership(
      userId,
      episode.season.mediaItemId,
    );

    if (!isAired(episode)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryEpisodeNotAired,
      );
    }

    assertWatchDateNotFuture(dto.watchedAt);

    const previouslyWatchedIds = await this.progress.watchedEpisodeIds(userId, {
      episode: { seasonId: episode.seasonId },
    });

    const { watch, replayed } = await this.createWatchUnlessReplayed(
      userId,
      episodeId,
      dto.watchedAt ? new Date(dto.watchedAt) : new Date(),
    );
    await this.eventBus.emitAsync(
      EpisodesWatchedEvent.NAME,
      new EpisodesWatchedEvent(userId, [watch.id]),
    );
    await this.syncSeasonAndSeriesXp(userId, [episode.seasonId]);

    await this.progress.syncFinishedAt(
      userId,
      episode.season.mediaItemId,
      episode.season.mediaItem.type,
    );

    await this.progress.endFinishedRewatches(userId, [
      episode.season.mediaItemId,
    ]);

    // A replay redoes the syncs above, which are idempotent: a retry after
    // the first request failed past its insert completes what it left. The
    // feed entries below would be posted twice, so it stops here.
    if (replayed) return toWatchDto(watch);

    await this.publishFinishedSeasons(
      userId,
      episode.season.mediaItemId,
      [episodeId],
      previouslyWatchedIds,
    );

    await this.eventBus.emitAsync(
      EpisodeLoggedEvent.NAME,
      new EpisodeLoggedEvent(userId, episode.season.mediaItemId),
    );

    return toWatchDto(watch);
  }

  /**
   * A viewing of the same episode dated within a few seconds of this one is
   * the same tap sent twice (a double tap, a retry after a lost response),
   * not a rewatch: it is answered with the viewing already logged. The lock
   * covers two copies arriving together.
   */
  private async createWatchUnlessReplayed(
    userId: string,
    episodeId: string,
    watchedAt: Date,
  ): Promise<{ watch: EpisodeWatch; replayed: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      await lockFor(tx, userId, episodeId);
      const replayed = await tx.episodeWatch.findFirst({
        where: {
          userId,
          episodeId,
          watchedAt: {
            gte: new Date(watchedAt.getTime() - REPLAY_WINDOW_MS),
            lte: new Date(watchedAt.getTime() + REPLAY_WINDOW_MS),
          },
        },
      });
      if (replayed) return { watch: replayed, replayed: true };

      const watch = await tx.episodeWatch.create({
        data: { userId, episodeId, watchedAt },
      });
      return { watch, replayed: false };
    });
  }

  /**
   * Mark every not-yet-watched episode of a season as watched in one go.
   * Already-watched episodes are skipped so this never inflates rewatch counts.
   */
  async watchSeason(userId: string, seasonId: string): Promise<void> {
    const season = await this.prisma.season.findUnique({
      where: { id: seasonId },
      select: { mediaItemId: true, mediaItem: { select: { type: true } } },
    });
    const episodes = await this.prisma.episode.findMany({
      where: { seasonId },
      select: { id: true, airDate: true },
    });

    if (!season || episodes.length === 0) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibrarySeasonEmpty,
      );
    }

    await this.progress.assertMediaOwnership(userId, season.mediaItemId);

    const previouslyWatchedIds = await this.progress.watchedEpisodeIds(userId, {
      episodeId: { in: episodes.map((e) => e.id) },
    });

    // Unreleased episodes (future airDate) are silently skipped rather than
    // blocking the whole season.
    const now = new Date();
    const airedIds = episodes.filter((e) => isAired(e, now)).map((e) => e.id);
    await this.markWatchedIfNew(
      userId,
      airedIds,
      await this.progress.rewatchStartedAt(userId, season.mediaItemId),
    );
    await this.progress.syncFinishedAt(
      userId,
      season.mediaItemId,
      season.mediaItem.type,
    );
    await this.progress.endFinishedRewatches(userId, [season.mediaItemId]);
    await this.publishFinishedSeasons(
      userId,
      season.mediaItemId,
      episodes.map((e) => e.id),
      previouslyWatchedIds,
    );
  }

  /**
   * Undo a whole season: removes every watch the user has recorded for its
   * episodes (all rewatches included, not just the latest one per episode) —
   * during a rewatch, only the ones since it began.
   */
  async unwatchSeason(
    userId: string,
    seasonId: string,
  ): Promise<RemovedEpisodeWatchesResponseDto> {
    const season = await this.prisma.season.findUnique({
      where: { id: seasonId },
      select: { mediaItemId: true, mediaItem: { select: { type: true } } },
    });

    if (!season) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibrarySeasonNotFound,
        undefined,
        "Season not found",
      );
    }

    await this.progress.assertMediaOwnership(userId, season.mediaItemId);

    const episodes = await this.prisma.episode.findMany({
      where: { seasonId },
      select: { id: true },
    });

    // Loaded before the deleteMany so revokeBySource still has the ids to
    // work with afterwards. Never award/revoke inside a
    // transaction, and here there's nothing left to look up post-delete).
    const where: Prisma.EpisodeWatchWhereInput = {
      userId,
      episodeId: { in: episodes.map((e) => e.id) },
      ...inViewing(
        await this.progress.rewatchStartedAt(userId, season.mediaItemId),
      ),
    };
    const watches = await this.prisma.episodeWatch.findMany({
      where,
      select: { id: true, episodeId: true, watchedAt: true },
    });

    await this.prisma.episodeWatch.deleteMany({ where });
    await this.publishWatchesRemoved(
      userId,
      watches.map((w) => w.id),
    );
    await this.syncSeasonAndSeriesXp(userId, [seasonId]);
    await this.progress.syncFinishedAt(
      userId,
      season.mediaItemId,
      season.mediaItem.type,
    );
    return { removed: watches.map(toRestoreBody) };
  }

  /**
   * "Watch up to here": mark every regular episode of the series from the start
   * up to and including the given one (specials excluded — they are not part of
   * the linear run). If the target itself is a special, only it is marked.
   */
  async watchThrough(userId: string, episodeId: string): Promise<void> {
    const target = await this.prisma.episode.findUnique({
      where: { id: episodeId },
      include: {
        season: { include: { mediaItem: { select: { type: true } } } },
      },
    });

    if (!target) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryEpisodeNotFound,
      );
    }

    await this.progress.assertMediaOwnership(userId, target.season.mediaItemId);

    if (!isAired(target)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryEpisodeNotAired,
      );
    }

    const rewatchStartedAt = await this.progress.rewatchStartedAt(
      userId,
      target.season.mediaItemId,
    );

    if (target.season.number === 0) {
      await this.markWatchedIfNew(userId, [episodeId], rewatchStartedAt);
    } else {
      const episodes = await this.prisma.episode.findMany({
        where: {
          season: { mediaItemId: target.season.mediaItemId, number: { gt: 0 } },
        },
        select: {
          id: true,
          number: true,
          airDate: true,
          season: { select: { number: true } },
        },
      });
      const now = new Date();
      const throughIds = episodes
        .filter(
          (e) =>
            (e.season.number < target.season.number ||
              (e.season.number === target.season.number &&
                e.number <= target.number)) &&
            isAired(e, now),
        )
        .map((e) => e.id);

      // Scoped to every regular episode of the series (not just `throughIds`)
      // so a season that was already fully watched before this call — but
      // only partially covered by `throughIds` (the target's own season) —
      // isn't under-counted as "newly" finished below.
      const previouslyWatchedIds = await this.progress.watchedEpisodeIds(
        userId,
        {
          episodeId: { in: episodes.map((e) => e.id) },
        },
      );

      await this.markWatchedIfNew(userId, throughIds, rewatchStartedAt);
      await this.publishFinishedSeasons(
        userId,
        target.season.mediaItemId,
        throughIds,
        previouslyWatchedIds,
      );
    }

    await this.progress.syncFinishedAt(
      userId,
      target.season.mediaItemId,
      target.season.mediaItem.type,
    );
    await this.progress.endFinishedRewatches(userId, [
      target.season.mediaItemId,
    ]);
  }

  private async markWatchedIfNew(
    userId: string,
    episodeIds: string[],
    rewatchStartedAt: Date | null = null,
  ): Promise<void> {
    if (episodeIds.length === 0) return;
    const watchedIds = await this.progress.watchedEpisodeIds(userId, {
      episodeId: { in: episodeIds },
      ...inViewing(rewatchStartedAt),
    });
    const newEpisodeIds = episodeIds.filter((id) => !watchedIds.has(id));
    const toCreate = newEpisodeIds.map((id) => ({ userId, episodeId: id }));

    if (toCreate.length > 0) {
      const created = await this.prisma.episodeWatch.createManyAndReturn({
        data: toCreate,
        select: { id: true },
      });
      await this.eventBus.emitAsync(
        EpisodesWatchedEvent.NAME,
        new EpisodesWatchedEvent(
          userId,
          created.map((w) => w.id),
        ),
      );

      // Grouped by season, not per-episode, so a whole-season/whole-series
      // mark-through only checks completion once per season involved.
      const touchedSeasons = await this.prisma.episode.findMany({
        where: { id: { in: newEpisodeIds } },
        distinct: ["seasonId"],
        select: { seasonId: true },
      });
      await this.syncSeasonAndSeriesXp(
        userId,
        touchedSeasons.map((e) => e.seasonId),
      );
    }
  }

  /**
   * Re-derives SEASON_COMPLETED/SERIES_COMPLETED after a watch change
   * touching `seasonIds`, awarding or revoking each as needed. Reuses
   * `isSeasonComplete`/`isSeriesComplete` from xp-verifiers.ts — the same
   * completion rule the nightly reconciliation checks — so this live path
   * and that sweep can never disagree. Called once per batch of episodes
   * touched (never per individual episode), grouped by the distinct
   * seasons/series involved.
   */
  async syncSeasonAndSeriesXp(
    userId: string,
    seasonIds: string[],
  ): Promise<void> {
    const uniqueSeasonIds = [...new Set(seasonIds)];
    if (uniqueSeasonIds.length === 0) return;

    const seasons = await this.prisma.season.findMany({
      where: { id: { in: uniqueSeasonIds } },
      select: { id: true, mediaItemId: true },
    });

    for (const season of seasons) {
      const complete = await isSeasonComplete(this.prisma, userId, season.id);

      const episodes = complete
        ? await this.prisma.episode.count({ where: { seasonId: season.id } })
        : 0;
      await this.eventBus.emitAsync(
        SeasonCompletionSyncedEvent.NAME,
        new SeasonCompletionSyncedEvent(userId, season.id, complete, episodes),
      );
    }

    const mediaItemIds = [...new Set(seasons.map((s) => s.mediaItemId))];
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId, mediaItemId: { in: mediaItemIds } },
      select: { id: true, mediaItemId: true },
    });

    for (const entry of entries) {
      const complete = await isSeriesComplete(this.prisma, userId, entry.id);

      const seasons = complete
        ? await this.prisma.season.count({
            where: { mediaItemId: entry.mediaItemId, number: { gt: 0 } },
          })
        : 0;
      await this.eventBus.emitAsync(
        SeriesCompletionSyncedEvent.NAME,
        new SeriesCompletionSyncedEvent(userId, entry.id, complete, seasons),
      );

      if (complete) {
        await this.progress.publishSagaIfCompleted(userId, entry.mediaItemId);
      }
    }
  }

  /**
   * Undo watching an episode: removes the user's most recent watch for it
   * (so it decrements a rewatch count, and unwatches the episode at one watch).
   */
  async unwatchEpisode(
    userId: string,
    episodeId: string,
  ): Promise<RemovedEpisodeWatchesResponseDto> {
    const latest = await this.prisma.episodeWatch.findFirst({
      where: { userId, episodeId },
      orderBy: { watchedAt: { sort: "desc", nulls: "last" } },
      include: {
        episode: {
          include: {
            season: { include: { mediaItem: { select: { type: true } } } },
          },
        },
      },
    });

    if (!latest) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryNoWatchToUndo,
      );
    }

    await this.progress.assertMediaOwnership(
      userId,
      latest.episode.season.mediaItemId,
    );

    await this.prisma.episodeWatch.delete({ where: { id: latest.id } });
    await this.publishWatchesRemoved(userId, [latest.id]);
    await this.syncSeasonAndSeriesXp(userId, [latest.episode.seasonId]);
    await this.progress.syncFinishedAt(
      userId,
      latest.episode.season.mediaItemId,
      latest.episode.season.mediaItem.type,
    );
    return { removed: [toRestoreBody(latest)] };
  }
}
