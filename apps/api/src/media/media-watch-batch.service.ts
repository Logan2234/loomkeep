import { ErrorCode } from "@loomkeep/shared/catalog";
import { type EpisodeWatchBatchAction } from "@loomkeep/shared/contracts";
import { MediaType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { AppException } from "../common/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { isAired } from "./airing-status.util";
import type {
  EpisodeWatchBatchResponseDto,
  EpisodeWatchRestoreBodyDto,
} from "./dto/episode-watches-batch.dto";
import { assertWatchDateNotFuture, seenInViewing } from "./media-entries.util";
import { MediaEpisodesService, toRestoreBody } from "./media-episodes.service";
import { MediaProgressService } from "./media-progress.service";
import { EpisodesWatchedEvent } from "./media.events";

/** Most episodes one bulk watch action can touch. */
const EPISODE_WATCH_BATCH_MAX = 500;

/** Most watches one undo can touch: a bulk unmark takes every rewatch along. */
const EPISODE_WATCH_UNDO_MAX = 5000;

/**
 * Many episodes marked at once, and the undo that puts their watches back.
 */
@Injectable()
export class MediaWatchBatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
    private readonly progress: MediaProgressService,
    private readonly episodes: MediaEpisodesService,
  ) {}

  /**
   * One action over episodes picked by hand, possibly across seasons: `watch`
   * skips what's already watched or not aired, `rewatch` what isn't watched,
   * `unwatch` removes every viewing. Effects are those of a whole-season mark
   * (one milestone per finished season, no per-episode activity), and the
   * result is what `undoEpisodeWatches` needs to put things back.
   */
  async batchEpisodeWatches(
    userId: string,
    action: EpisodeWatchBatchAction,
    episodeIds: string[],
  ): Promise<EpisodeWatchBatchResponseDto> {
    const ids = [...new Set(episodeIds)];

    if (ids.length > EPISODE_WATCH_BATCH_MAX) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryWatchBatchTooLarge,
      );
    }

    const episodes = await this.ownedEpisodes(userId, ids);
    const rewatches = new Map(
      (
        await this.prisma.mediaEntry.findMany({
          where: {
            userId,
            mediaItemId: {
              in: [...new Set(episodes.map((e) => e.season.mediaItemId))],
            },
          },
          select: { mediaItemId: true, rewatchStartedAt: true },
        })
      ).map((e) => [e.mediaItemId, e.rewatchStartedAt]),
    );
    const mediaOf = new Map(episodes.map((e) => [e.id, e.season.mediaItemId]));
    // During a rewatch, watching, unwatching and what counts as watched only
    // concern the viewings since it began; rewatching still takes any.
    const allWatches = await this.prisma.episodeWatch.findMany({
      where: { userId, episodeId: { in: ids } },
      select: { id: true, episodeId: true, watchedAt: true },
    });
    const watches = allWatches.filter((watch) =>
      seenInViewing(
        watch.watchedAt,
        rewatches.get(mediaOf.get(watch.episodeId)!) ?? null,
      ),
    );
    const watchedIds = new Set(watches.map((watch) => watch.episodeId));
    const everWatchedIds = new Set(allWatches.map((watch) => watch.episodeId));

    if (action === "unwatch") {
      await this.prisma.episodeWatch.deleteMany({
        where: { id: { in: watches.map((watch) => watch.id) } },
      });
      await this.episodes.publishWatchesRemoved(
        userId,
        watches.map((watch) => watch.id),
      );
      await this.syncAfterWatchChange(
        userId,
        episodes,
        watches.map((watch) => watch.episodeId),
      );
      return {
        created: [],
        removed: watches.map(toRestoreBody),
      };
    }

    const now = new Date();
    const targets = episodes.filter((episode) =>
      action === "rewatch"
        ? everWatchedIds.has(episode.id)
        : !watchedIds.has(episode.id) && isAired(episode, now),
    );
    const previouslyWatchedIds =
      action === "watch"
        ? await this.progress.watchedEpisodeIds(userId, {
            episode: {
              seasonId: { in: targets.map((episode) => episode.seasonId) },
            },
          })
        : new Set<string>();

    const created = await this.prisma.episodeWatch.createManyAndReturn({
      data: targets.map((episode) => ({ userId, episodeId: episode.id })),
      select: { id: true, episodeId: true },
    });
    await this.eventBus.emitAsync(
      EpisodesWatchedEvent.NAME,
      new EpisodesWatchedEvent(
        userId,
        created.map((watch) => watch.id),
      ),
    );

    await this.syncAfterWatchChange(userId, targets);

    if (action === "watch") {
      for (const mediaItemId of new Set(
        targets.map((episode) => episode.season.mediaItemId),
      )) {
        await this.episodes.publishFinishedSeasons(
          userId,
          mediaItemId,
          targets
            .filter((episode) => episode.season.mediaItemId === mediaItemId)
            .map((episode) => episode.id),
          previouslyWatchedIds,
        );
      }
    }

    return { created, removed: [] };
  }

  /**
   * Takes a bulk action back: viewings it created go, viewings it removed come
   * back with their original dates. Nothing is announced, as the viewer is
   * only returning to where they stood.
   */
  async undoEpisodeWatches(
    userId: string,
    {
      deleteWatchIds = [],
      restore = [],
    }: {
      deleteWatchIds?: string[];
      restore?: EpisodeWatchRestoreBodyDto[];
    },
  ): Promise<void> {
    if (deleteWatchIds.length + restore.length > EPISODE_WATCH_UNDO_MAX) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryWatchBatchTooLarge,
      );
    }

    const toDelete = await this.prisma.episodeWatch.findMany({
      where: { id: { in: deleteWatchIds } },
      select: { id: true, userId: true, episodeId: true },
    });

    if (toDelete.some((watch) => watch.userId !== userId)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.LibraryEntryForbidden,
      );
    }

    const episodes = await this.ownedEpisodes(userId, [
      ...new Set([
        ...toDelete.map((watch) => watch.episodeId),
        ...restore.map((row) => row.episodeId),
      ]),
    ]);

    // A restore only brings back what a bulk action removed, so it obeys
    // the same rules as the viewing it restores: aired, not dated ahead.
    const now = new Date();
    const restoredIds = new Set(restore.map((row) => row.episodeId));

    if (
      episodes.some(
        (episode) => restoredIds.has(episode.id) && !isAired(episode, now),
      )
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryEpisodeNotAired,
      );
    }

    restore.forEach((row) => assertWatchDateNotFuture(row.watchedAt, now));

    // The series that taking these viewings away had left unfinished.
    const forgotten = (
      await this.prisma.mediaEntry.findMany({
        where: {
          userId,
          finishedOnce: false,
          mediaItemId: { in: episodes.map((e) => e.season.mediaItemId) },
        },
        select: { mediaItemId: true },
      })
    ).map((entry) => entry.mediaItemId);

    const [, created] = await this.prisma.$transaction([
      this.prisma.episodeWatch.deleteMany({
        where: { id: { in: toDelete.map((watch) => watch.id) } },
      }),
      this.prisma.episodeWatch.createManyAndReturn({
        data: restore.map((row) => ({
          userId,
          episodeId: row.episodeId,
          // Null stays null: a missing value would take the column's now().
          watchedAt: row.watchedAt ? new Date(row.watchedAt) : null,
        })),
        select: { id: true },
      }),
    ]);

    await this.episodes.publishWatchesRemoved(
      userId,
      toDelete.map((watch) => watch.id),
    );
    await this.eventBus.emitAsync(
      EpisodesWatchedEvent.NAME,
      new EpisodesWatchedEvent(
        userId,
        created.map((watch) => watch.id),
      ),
    );
    await this.syncAfterWatchChange(
      userId,
      episodes,
      toDelete.map((watch) => watch.episodeId),
    );

    if (restore.length > 0) {
      for (const mediaItemId of forgotten) {
        await this.progress.recoverRewatches(userId, mediaItemId);
      }
    }
  }

  /** The episodes, once the caller is known to track every work they're from. */
  private async ownedEpisodes(userId: string, episodeIds: string[]) {
    const episodes = await this.prisma.episode.findMany({
      where: { id: { in: episodeIds } },
      select: {
        id: true,
        airDate: true,
        seasonId: true,
        season: {
          select: { mediaItemId: true, mediaItem: { select: { type: true } } },
        },
      },
    });

    if (episodes.length !== episodeIds.length) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryEpisodeNotFound,
      );
    }

    for (const mediaItemId of new Set(
      episodes.map((episode) => episode.season.mediaItemId),
    )) {
      await this.progress.assertMediaOwnership(userId, mediaItemId);
    }

    return episodes;
  }

  /** Never inside the write's transaction: XP is awarded and revoked here. */
  private async syncAfterWatchChange(
    userId: string,
    episodes: {
      seasonId: string;
      season: { mediaItemId: string; mediaItem: { type: MediaType } };
    }[],
    unwatchedEpisodeIds: string[] = [],
  ): Promise<void> {
    await this.episodes.syncSeasonAndSeriesXp(
      userId,
      episodes.map((episode) => episode.seasonId),
    );
    const types = new Map(
      episodes.map((episode) => [
        episode.season.mediaItemId,
        episode.season.mediaItem.type,
      ]),
    );

    for (const [mediaItemId, type] of types) {
      await this.progress.syncFinishedAt(userId, mediaItemId, type);

      if (unwatchedEpisodeIds.length > 0) {
        await this.progress.undoFinishes(
          userId,
          mediaItemId,
          unwatchedEpisodeIds,
        );
      }
    }

    await this.progress.endFinishedRewatches(userId, [...types.keys()]);
  }
}
