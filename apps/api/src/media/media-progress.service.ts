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
import { deriveStatus, normalizeAiringFinished } from "./status.util";

import { airedWhere } from "./airing-status.util";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import type { ProgressResponseDto } from "./dto/progress-response.dto";
import { rememberFirstFinish } from "./first-finish.util";
import {
  EntryWithMedia,
  materializedProgress,
  MEDIA_SAGA_STATUS,
  nextEpisodeOf,
  seenInViewing,
} from "./media-entries.util";
import { toEntryDto } from "./media-entry.mapper";
import { finishedRewatches } from "./rewatch.util";

/** Where a user stands in one work. */
interface Viewing {
  progress: ProgressResponseDto | null;
  lastWatchedAt: Date | null;
}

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
   * reaching the end (UP_TO_DATE counts too — everything released has been
   * seen, even if the show is still airing).
   */
  async syncFinishedAt(
    userId: string,
    mediaItemId: string,
    type: MediaType,
  ): Promise<Date | null> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: { status: true, finishedAt: true, finishedOnce: true },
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

    if (finished && type !== "MOVIE" && !entry.finishedOnce)
      await rememberFirstFinish(this.prisma, userId, mediaItemId);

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
   * A series' rewatch is over once every aired episode was seen again. Closing
   * it counts one more time seen, only for the caller that did close it: two
   * requests may both see the last episode ticked.
   */
  async endFinishedRewatches(
    userId: string,
    mediaItemIds: string[],
  ): Promise<void> {
    const entries = await this.prisma.mediaEntry.findMany({
      where: {
        userId,
        mediaItemId: { in: mediaItemIds },
        rewatchStartedAt: { not: null },
        mediaItem: { type: { not: MediaType.MOVIE } },
      },
      select: {
        id: true,
        mediaItemId: true,
        rewatchStartedAt: true,
        lastWatchedAt: true,
      },
    });

    for (const entry of entries) {
      const progress = await this.computeProgress(
        userId,
        entry.mediaItemId,
        entry.rewatchStartedAt,
      );

      if (progress && !progress.nextEpisode) {
        const startedAt = entry.rewatchStartedAt;
        await this.prisma.$transaction(async (tx) => {
          const closed = await tx.mediaEntry.updateMany({
            where: { id: entry.id, rewatchStartedAt: startedAt },
            data: { rewatchStartedAt: null },
          });
          if (closed.count === 0) return;

          await tx.seriesRewatch.create({
            data: {
              mediaEntryId: entry.id,
              startedAt,
              finishedAt: entry.lastWatchedAt ?? new Date(),
            },
          });
        });
      }
    }
  }

  /**
   * What unticking episodes takes back. One left without any viewing means the
   * series is no longer seen to the end: neither the times it was counted nor a
   * rewatch stand. Otherwise, a rewatch that had ended may go on.
   */
  async undoFinishes(
    userId: string,
    mediaItemId: string,
    unwatchedEpisodeIds: string[],
  ): Promise<void> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: {
        id: true,
        finishedOnce: true,
        firstFinishedAt: true,
        rewatchStartedAt: true,
        rewatches: { select: { finishedAt: true } },
      },
    });
    if (!entry) return;

    // An episode out since the series was first finished says nothing of it.
    const finishes = [
      entry.firstFinishedAt,
      ...entry.rewatches.map((rewatch) => rewatch.finishedAt),
    ].flatMap((date) => date?.getTime() ?? []);
    const unseen = await this.prisma.episode.count({
      where: {
        id: { in: unwatchedEpisodeIds },
        season: { number: { gt: 0 } },
        ...airedWhere(
          finishes.length > 0 ? new Date(Math.min(...finishes)) : new Date(),
        ),
        watches: { none: { userId } },
      },
    });

    if (unseen === 0) {
      return this.takeBackRewatches(userId, entry, unwatchedEpisodeIds);
    }

    if (!entry.finishedOnce && !entry.rewatchStartedAt) return;

    await this.prisma.$transaction([
      // The ones added by hand or imported have no start: they stay.
      this.prisma.seriesRewatch.deleteMany({
        where: { mediaEntryId: entry.id, startedAt: { not: null } },
      }),
      this.prisma.mediaEntry.update({
        where: { id: entry.id },
        data: {
          finishedOnce: false,
          firstFinishedAt: null,
          rewatchStartedAt: null,
        },
      }),
    ]);
  }

  /**
   * Counts again the rewatches `undoFinishes` dropped, once the viewings that
   * made them are back and the series is seen to the end again.
   */
  async recoverRewatches(userId: string, mediaItemId: string): Promise<void> {
    const entry = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId } },
      select: {
        id: true,
        finishedOnce: true,
        _count: { select: { rewatches: true } },
      },
    });
    if (!entry?.finishedOnce) return;

    const episodes = await this.prisma.episode.findMany({
      where: { season: { mediaItemId, number: { gt: 0 } }, ...airedWhere() },
      select: { watches: { where: { userId }, select: { watchedAt: true } } },
    });
    const missing = finishedRewatches(
      episodes.map((episode) => episode.watches.map((w) => w.watchedAt)),
    ).slice(entry._count.rewatches);
    await this.prisma.seriesRewatch.createMany({
      data: missing.map((rewatch) => ({ mediaEntryId: entry.id, ...rewatch })),
    });
  }

  /**
   * Unticking an episode of a rewatch that had ended takes that rewatch back:
   * an episode out by its end no longer has a viewing between its start and the
   * next one's. The latest goes on from where it stood, unless another is under
   * way; an older one no longer counts.
   */
  private async takeBackRewatches(
    userId: string,
    entry: { id: string; rewatchStartedAt: Date | null },
    unwatchedEpisodeIds: string[],
  ): Promise<void> {
    // Added by hand or imported: no telling which viewings were its own.
    const rewatches = await this.prisma.seriesRewatch.findMany({
      where: { mediaEntryId: entry.id, startedAt: { not: null } },
      orderBy: { startedAt: "desc" },
    });
    let nextStart = entry.rewatchStartedAt;

    for (const { id, startedAt, finishedAt } of rewatches) {
      const undone = await this.prisma.episode.count({
        where: {
          id: { in: unwatchedEpisodeIds },
          season: { number: { gt: 0 } },
          ...airedWhere(finishedAt ?? undefined),
          watches: {
            none: {
              userId,
              watchedAt: { gte: startedAt!, lt: nextStart ?? undefined },
            },
          },
        },
      });

      if (undone > 0) {
        await this.prisma.$transaction([
          this.prisma.seriesRewatch.deleteMany({ where: { id } }),
          ...(nextStart
            ? []
            : [
                this.prisma.mediaEntry.update({
                  where: { id: entry.id },
                  data: { rewatchStartedAt: startedAt },
                }),
              ]),
        ]);
      }

      nextStart = startedAt;
    }
  }

  /**
   * The rewatch column an update writes: unchanged when not asked, cleared on
   * stop, kept when already rewatching. Only a title seen to the end starts
   * one: from the viewing that prompted it when the caller names it, right now
   * otherwise. Never guessed from the latest viewing, which may be the end of
   * the previous rewatch: its episodes would count as already seen again.
   */
  async rewatchStartedAtFor(
    userId: string,
    entry: {
      mediaItemId: string;
      status: EntryStatus;
      watchedEpisodes: number;
      rewatchStartedAt: Date | null;
    },
    rewatching: boolean | undefined,
    fromWatchId: string | undefined,
  ): Promise<Date | null | undefined> {
    if (rewatching === undefined) return undefined;
    if (!rewatching) return null;
    if (entry.rewatchStartedAt) return entry.rewatchStartedAt;

    const mediaItem = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: entry.mediaItemId },
      select: { type: true, status: true, episodeCount: true },
    });
    const status = deriveStatus(
      mediaItem.type,
      materializedProgress({ ...entry, mediaItem }),
      normalizeAiringFinished(mediaItem.status),
      entry.status,
    );

    if (status !== "COMPLETED" && status !== "UP_TO_DATE") {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.LibraryRewatchNotFinished,
      );
    }

    if (mediaItem.type === "MOVIE" || !fromWatchId) return new Date();

    const from = await this.prisma.episodeWatch.findFirst({
      where: {
        id: fromWatchId,
        userId,
        episode: { season: { mediaItemId: entry.mediaItemId } },
      },
      select: { watchedAt: true },
    });
    if (!from?.watchedAt) return new Date();

    // A viewing of the first time round isn't one of a rewatch: from there,
    // first viewings would count as seen again.
    const firstTime = await this.prisma.episode.count({
      where: {
        season: { mediaItemId: entry.mediaItemId, number: { gt: 0 } },
        ...airedWhere(),
        watches: {
          none: {
            userId,
            OR: [{ watchedAt: null }, { watchedAt: { lt: from.watchedAt } }],
          },
        },
      },
    });
    if (firstTime > 0) return new Date();

    // Already part of a rewatch that ended: confirming it twice, or late,
    // neither counts it again nor starts another.
    const counted = await this.prisma.seriesRewatch.count({
      where: {
        mediaEntry: { userId, mediaItemId: entry.mediaItemId },
        startedAt: { lte: from.watchedAt },
        finishedAt: { gte: from.watchedAt },
      },
    });
    return counted > 0 ? null : from.watchedAt;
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

    const statuses = new Map<string, EntryStatus>();

    for (const entry of entries) {
      const sourceId = entry.mediaItem.externalIds[0]?.externalId;
      if (!sourceId) continue;
      statuses.set(
        sourceId,
        deriveStatus(
          entry.mediaItem.type,
          materializedProgress(entry),
          normalizeAiringFinished(entry.mediaItem.status),
          entry.status,
          !!entry.rewatchStartedAt,
        ),
      );
    }

    return statuses;
  }

  /**
   * The progress and last viewing of each of these works, in two queries
   * however many they are. Progress is null for a movie, or a work without
   * any episode listing.
   *
   * Season 0 holds specials on TMDB: they are watchable but excluded from the
   * watched/total progress so "100%" means the regular run is complete.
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
    const watchedRegularIdsByMedia = new Map<string, Set<string>>();
    const lastWatchedByMedia = new Map<string, Date>();

    for (const w of watches) {
      const mediaItemId = w.episode.season.mediaItemId;

      if (w.watchedAt) {
        const prevLast = lastWatchedByMedia.get(mediaItemId);
        if (!prevLast || w.watchedAt > prevLast)
          lastWatchedByMedia.set(mediaItemId, w.watchedAt);
      }

      const countsForProgress = seenInViewing(
        w.watchedAt,
        rewatchStartedAt.get(mediaItemId) ?? null,
      );

      if (w.episode.season.number > 0 && countsForProgress) {
        const set = watchedRegularIdsByMedia.get(mediaItemId);
        if (set) set.add(w.episodeId);
        else watchedRegularIdsByMedia.set(mediaItemId, new Set([w.episodeId]));
      }
    }

    const now = new Date();

    for (const mediaItemId of mediaItemIds) {
      const mediaEpisodes = episodesByMedia.get(mediaItemId);

      if (!mediaEpisodes || mediaEpisodes.length === 0) {
        result.set(mediaItemId, {
          progress: null,
          lastWatchedAt: lastWatchedByMedia.get(mediaItemId) ?? null,
        });
        continue;
      }

      const watchedIds =
        watchedRegularIdsByMedia.get(mediaItemId) ?? new Set<string>();
      const next = nextEpisodeOf(
        mediaEpisodes,
        watchedIds,
        rewatchStartedAt.has(mediaItemId),
        now,
      );
      result.set(mediaItemId, {
        progress: {
          watchedEpisodes: watchedIds.size,
          totalEpisodes: mediaEpisodes.length,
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
        lastWatchedAt: lastWatchedByMedia.get(mediaItemId) ?? null,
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
    const { progress, lastWatchedAt } = await this.viewingOf(
      userId,
      entry.mediaItemId,
      entry.rewatchStartedAt,
    );
    return toEntryDto(entry, progress, lastWatchedAt, rating);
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
