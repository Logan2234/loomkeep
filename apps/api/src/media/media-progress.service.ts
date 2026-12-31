import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type CatalogSource,
  Domain,
  EntryStatus,
  MediaType,
} from "@loomkeep/shared/enums";

import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type {
  ExternalSource as DbExternalSource,
  Prisma,
} from "@prisma/client";
import { AppException } from "../common/app.exception";
import { assertEntryOwnership } from "../work/entry-lifecycle.util";
import { SagaCompletedEvent } from "../work/entry.events";
import type { MyServices } from "./streaming-offers.util";
import { resolveWatchRegion } from "./watch-region.util";

import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { LOAN_INCLUDE } from "../work/entry-loan.util";
import { completedSagaWorks } from "../work/saga-progress.util";
import { announcedEpisodes, entryStatus } from "./status.util";

import { isAired } from "./airing-status.util";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import type { ProgressResponseDto } from "./dto/progress-response.dto";
import {
  type EntryWithMedia,
  MEDIA_SAGA_STATUS,
  seenInViewing,
  type Viewing,
} from "./media-entries.util";
import { toEntryDto } from "./media-entry.mapper";
import { nextInRewatch } from "./rewatch.util";
import {
  finishRewatch,
  type RemovedViewing,
  settle,
  startRewatch,
  stopRewatch,
} from "./series-state.util";
import { changeSeriesState } from "./series-state.writer";

/**
 * What every part of a media entry builds on: its progress (watched
 * episodes, rewatch, next episode), the DTO it is sent as, ownership checks
 * and the saga check. Shared by the library, episode and detail services.
 */
@Injectable()
export class MediaProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
  ) {}

  /**
   * Keeps `finishedAt` in sync with "has the viewer finished this work":
   * nothing in the UI sets it directly, but `CommentService.isMasked` reads
   * it for the work-level spoiler gate on MEDIA-target threads, so without
   * this a finished movie/series' discussion stays blurred forever. Movies
   * follow the raw COMPLETED status; series/anime follow watch progress
   * reaching the end of every listed episode, announced ones included.
   */
  async syncFinishedAt(
    userId: string,
    mediaItemId: string,
    type: MediaType,
  ): Promise<Date | null> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: { status: true, finishedAt: true },
    });
    if (!entry) return null;

    let finished: boolean;

    if (type === "MOVIE") {
      finished = entry.status === "COMPLETED";
    } else {
      const progress = await this.computeProgress(userId, mediaItemId);
      finished =
        !!progress &&
        progress.totalEpisodes > 0 &&
        progress.watchedEpisodes >= progress.totalEpisodes;
    }

    if (finished === !!entry.finishedAt) return entry.finishedAt;

    const finishedAt = finished ? new Date() : null;
    await this.prisma.mediaEntry.update({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      data: { finishedAt },
    });
    return finishedAt;
  }

  async watchedEpisodeIds(
    userId: string,
    where: Prisma.EpisodeWatchWhereInput,
  ): Promise<Set<string>> {
    const watches = await this.prisma.episodeWatch.findMany({
      where: { ...where, userId },
      distinct: ["episodeId"],
      select: { episodeId: true },
    });
    return new Set(watches.map((watch) => watch.episodeId));
  }

  /** When the user's rewatch of this work began, if one is on. */
  async rewatchStartedAt(
    userId: string,
    mediaItemId: string,
  ): Promise<Date | null> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: { rewatchStartedAt: true },
    });
    return entry?.rewatchStartedAt ?? null;
  }

  /**
   * After any change to a series' viewings: ends the rewatch they complete,
   * takes back what they no longer back (see series-state.util.ts).
   */
  async settleSeries(
    userId: string,
    mediaItemId: string,
    removed: RemovedViewing[] = [],
  ): Promise<void> {
    await changeSeriesState(
      this.prisma,
      userId,
      mediaItemId,
      (state, episodes) => settle(state, episodes, removed),
    );
  }

  /**
   * Begins a series' rewatch, from the viewing that prompted it when the caller
   * names it. Refused unless everything out was seen.
   */
  async startSeriesRewatch(
    userId: string,
    mediaItemId: string,
    fromWatchId: string | undefined,
  ): Promise<void> {
    const from =
      fromWatchId === undefined
        ? null
        : await this.prisma.episodeWatch.findFirst({
            where: {
              id: fromWatchId,
              userId,
              episode: { season: { mediaItemId } },
            },
            select: { watchedAt: true },
          });
    const started = await changeSeriesState(
      this.prisma,
      userId,
      mediaItemId,
      (state, episodes, now) =>
        startRewatch(state, episodes, now, from?.watchedAt),
    );

    if (!started) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.LibraryRewatchNotFinished,
      );
    }
  }

  /** Ends a series' rewatch by hand: counted as seen again, or not. */
  async endSeriesRewatch(
    userId: string,
    mediaItemId: string,
    counted: boolean,
  ): Promise<void> {
    await changeSeriesState(
      this.prisma,
      userId,
      mediaItemId,
      (state, episodes, now) =>
        counted ? finishRewatch(state, episodes, now) : stopRewatch(state),
    );
  }

  assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.mediaEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }

  /**
   * Sibling of `assertEntryOwnership` for the watch endpoints, which are
   * addressed by episode/season id and so only know the media item. A missing
   * entry is a 403, never an implicit "track it for them": creating one here
   * would fire WORK_ADDED/DOMAIN_STARTED off a request that never asked to
   * follow the work.
   */
  async assertMediaOwnership(
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: { id: true },
    });

    if (!entry) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.LibraryEntryForbidden,
      );
    }
  }

  /**
   * Publishes the item's saga (a film collection) once every released work in
   * it is seen and nothing is announced. Checked on each finish, the only
   * moment it can become true.
   */
  async publishSagaIfCompleted(
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const item = await this.prisma.mediaItem.findUnique({
      where: { id: mediaItemId },
      select: { sagaKey: true },
    });
    if (!item?.sagaKey) return;
    const saga = await this.prisma.saga.findUnique({
      where: { key: item.sagaKey },
      select: {
        title: true,
        members: { select: { sourceId: true, upcoming: true } },
      },
    });
    if (!saga) return;

    const statuses = await this.statusesBySourceId(
      userId,
      "TMDB",
      "MOVIE",
      saga.members.map((m) => m.sourceId),
    );

    const works = completedSagaWorks(
      saga.members.map((m) => ({
        upcoming: m.upcoming,
        status: statuses.get(m.sourceId) ?? null,
      })),
      MEDIA_SAGA_STATUS,
    );
    if (works === null) return;

    await this.eventBus.emitAsync(
      SagaCompletedEvent.NAME,
      new SagaCompletedEvent(
        userId,
        Domain.MEDIA,
        { key: item.sagaKey, title: saga.title },
        works,
      ),
    );
  }

  /**
   * The viewer's effective status for each of these catalogue works they
   * track, keyed by source id — the same derivation as the library list.
   */
  async statusesBySourceId(
    userId: string,
    source: CatalogSource,
    type: MediaType,
    sourceIds: string[],
  ): Promise<Map<string, EntryStatus>> {
    const externalId = {
      source: source as DbExternalSource,
      type,
      externalId: { in: sourceIds },
    };
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId, mediaItem: { externalIds: { some: externalId } } },
      select: {
        status: true,
        watchedEpisodes: true,
        rewatchStartedAt: true,
        mediaItem: {
          select: {
            id: true,
            type: true,
            status: true,
            episodeCount: true,
            externalIds: {
              where: { source: externalId.source, type },
              select: { externalId: true },
            },
          },
        },
      },
    });

    const announced = await announcedEpisodes(
      this.prisma,
      userId,
      entries.map((entry) => entry.mediaItem.id),
    );
    const statuses = new Map<string, EntryStatus>();

    for (const entry of entries) {
      const sourceId = entry.mediaItem.externalIds[0]?.externalId;
      if (!sourceId) continue;
      statuses.set(sourceId, entryStatus(entry, announced));
    }

    return statuses;
  }

  /**
   * The progress and last viewing of each of these works, in two queries
   * however many they are. Progress is null for a movie, or a work without
   * any episode listing.
   *
   * Season 0 holds specials on TMDB: they are watchable but excluded from the
   * watched/total progress so "100%" means the regular run is complete. During
   * a rewatch, progress is over what it covers: the episodes seen before it.
   */
  async computeProgressBatch(
    userId: string,
    mediaItemIds: string[],
    rewatchStartedAt: Map<string, Date> = new Map(),
  ): Promise<Map<string, Viewing>> {
    const result = new Map<string, Viewing>();
    if (mediaItemIds.length === 0) return result;

    const episodes = await this.prisma.episode.findMany({
      where: {
        season: { mediaItemId: { in: mediaItemIds }, number: { gt: 0 } },
      },
      orderBy: [{ season: { number: "asc" } }, { number: "asc" }],
      select: {
        id: true,
        number: true,
        airDate: true,
        season: { select: { number: true, mediaItemId: true } },
      },
    });
    const episodesByMedia = new Map<string, typeof episodes>();

    for (const e of episodes) {
      const list = episodesByMedia.get(e.season.mediaItemId);
      if (list) list.push(e);
      else episodesByMedia.set(e.season.mediaItemId, [e]);
    }

    // Watches across ALL seasons (specials included) — `lastWatchedAt`
    // tracks any viewing, while progress below only counts regular ones.
    const watches = await this.prisma.episodeWatch.findMany({
      where: {
        userId,
        episode: { season: { mediaItemId: { in: mediaItemIds } } },
      },
      select: {
        episodeId: true,
        watchedAt: true,
        episode: {
          select: { season: { select: { mediaItemId: true, number: true } } },
        },
      },
    });
    // Regular episodes only: seen at all, before the rewatch under way, since.
    const seen = new Set<string>();
    const seenBefore = new Set<string>();
    const seenAgain = new Set<string>();
    const lastWatchedByMedia = new Map<string, Date>();

    for (const { episodeId, watchedAt, episode } of watches) {
      const { mediaItemId, number } = episode.season;

      if (watchedAt) {
        const prevLast = lastWatchedByMedia.get(mediaItemId);
        if (!prevLast || watchedAt > prevLast)
          lastWatchedByMedia.set(mediaItemId, watchedAt);
      }

      if (number === 0) continue;

      seen.add(episodeId);
      const startedAt = rewatchStartedAt.get(mediaItemId) ?? null;
      if (!startedAt) continue;
      (seenInViewing(watchedAt, startedAt) ? seenAgain : seenBefore).add(
        episodeId,
      );
    }

    const now = new Date();

    for (const mediaItemId of mediaItemIds) {
      const lastWatchedAt = lastWatchedByMedia.get(mediaItemId) ?? null;
      const all = episodesByMedia.get(mediaItemId) ?? [];

      if (all.length === 0) {
        result.set(mediaItemId, {
          progress: null,
          counts: null,
          lastWatchedAt,
        });
        continue;
      }

      const rewatching = rewatchStartedAt.has(mediaItemId);
      const run = rewatching ? all.filter((e) => seenBefore.has(e.id)) : all;
      const done = rewatching ? seenAgain : seen;
      const next = rewatching
        ? nextInRewatch(run, (e) => done.has(e.id))
        : (run.find((e) => isAired(e, now) && !done.has(e.id)) ?? null);
      result.set(mediaItemId, {
        progress: {
          watchedEpisodes: run.filter((e) => done.has(e.id)).length,
          totalEpisodes: run.length,
          nextEpisode: next
            ? {
                episodeId: next.id,
                seasonNumber: next.season.number,
                episodeNumber: next.number,
                title: null,
                runtimeMin: null,
              }
            : null,
        },
        counts: {
          watched: all.filter((e) => seen.has(e.id)).length,
          left: all.filter((e) => isAired(e, now) && !seen.has(e.id)).length,
          total: all.length,
        },
        lastWatchedAt,
      });
    }

    return result;
  }

  /** Names the next episodes of a page of entries, and gives their length. */
  async describeNextEpisodes(
    viewings: Map<string, Viewing>,
    lang = "",
  ): Promise<void> {
    const nexts = [...viewings.values()].flatMap(
      ({ progress }) => progress?.nextEpisode ?? [],
    );
    if (nexts.length === 0) return;

    const episodes = await this.prisma.episode.findMany({
      where: { id: { in: nexts.map((next) => next.episodeId) } },
      select: {
        id: true,
        title: true,
        runtimeMin: true,
        translations: { where: { locale: lang }, select: { title: true } },
      },
    });
    const byId = new Map(episodes.map((episode) => [episode.id, episode]));

    for (const next of nexts) {
      const episode = byId.get(next.episodeId);
      next.title = episode?.translations[0]?.title ?? episode?.title ?? null;
      next.runtimeMin = episode?.runtimeMin ?? null;
    }
  }

  async computeProgress(
    userId: string,
    mediaItemId: string,
    rewatchStartedAt: Date | null = null,
  ): Promise<ProgressResponseDto | null> {
    const { progress } = await this.viewingOf(
      userId,
      mediaItemId,
      rewatchStartedAt,
    );
    return progress;
  }

  /** The DTO of one entry, with its progress read now. */
  async entryDto(
    userId: string,
    entry: EntryWithMedia,
    rating: number | null,
  ): Promise<LibraryEntryResponseDto> {
    return toEntryDto(
      entry,
      await this.viewingOf(userId, entry.mediaItemId, entry.rewatchStartedAt),
      rating,
    );
  }

  private async viewingOf(
    userId: string,
    mediaItemId: string,
    rewatchStartedAt: Date | null,
  ): Promise<Viewing> {
    const viewings = await this.computeProgressBatch(
      userId,
      [mediaItemId],
      rewatchStartedAt ? new Map([[mediaItemId, rewatchStartedAt]]) : undefined,
    );
    return viewings.get(mediaItemId)!;
  }

  async movieRegion(userId: string, acceptLanguage?: string): Promise<string> {
    const user = preferencesOf(
      await this.prisma.userPreferences.findUnique({
        where: { userId: userId },
        select: { watchRegion: true },
      }),
    );
    return resolveWatchRegion(user.watchRegion ?? undefined, acceptLanguage);
  }

  /** The user's streaming services, and the country whose offers count. */
  async myServices(
    userId: string,
    acceptLanguage?: string,
  ): Promise<MyServices> {
    const user = preferencesOf(
      await this.prisma.userPreferences.findUnique({
        where: { userId },
        select: { watchRegion: true, watchProviderIds: true },
      }),
    );
    return {
      region: resolveWatchRegion(user.watchRegion ?? undefined, acceptLanguage),
      providerIds: user.watchProviderIds,
    };
  }
}
