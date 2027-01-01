import { ErrorCode } from "@loomkeep/shared/catalog";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import {
  Domain,
  EntryStatus,
  MediaType,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { RatingService } from "../reviews/rating.service";

import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { AppException } from "../common/app.exception";
import { toDateOrNull } from "../common/date.util";
import { EventsGateway } from "../events/events.gateway";
import {
  addToList,
  applyBulkUpdate,
  applyToEntries,
  assertBulkTarget,
  assertBulkUpdate,
} from "../work/bulk-entries.util";
import {
  deleteOwnedReplay,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
} from "../work/entry-lifecycle.util";
import { MediaItemService } from "./media-item.service";
import { FilmReplayLoggedEvent, FilmReplayRemovedEvent } from "./media.events";
import { assertMediaReleased, isMovieItemUpcoming } from "./movie-release.util";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListItemService } from "../lists/list-item.service";
import { PrismaService } from "../prisma/prisma.service";
import { AgeGateService } from "../users/age-gate.service";
import { loanUpdate, ownershipSourceUpdate } from "../work/entry-loan.util";
import {
  publishCompletionChange,
  publishStatusChange,
} from "../work/entry-publish.util";
import { EntryAddedEvent, EntryRemovedEvent } from "../work/entry.events";
import { AddMovieReplayDto } from "./dto/add-movie-replay.dto";
import type { BulkUpdateEntriesBody } from "./dto/bulk-update-entries.dto";
import { UpdateEntryDto } from "./dto/update-entry.dto";
import { UpsertEntryDto } from "./dto/upsert-entry.dto";

import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import { MediaBrowseService } from "./media-browse.service";
import { assertWatchDateNotFuture, ENTRY_INCLUDE } from "./media-entries.util";
import { MediaEpisodesService } from "./media-episodes.service";
import { MediaProgressService } from "./media-progress.service";
import { announcedEpisodes, entryStatus, STATUS_SELECT } from "./status.util";

/**
 * A status change in the terms of a rewatch: asking for REWATCHING starts one,
 * and giving up while seeing a title again gives up the rewatch, not a title
 * already seen.
 */
function readStatus(
  dto: UpdateEntryDto,
  entry: { status: string; rewatchStartedAt: Date | null },
  isMovie: boolean,
): UpdateEntryDto {
  const { status, ...rest } = dto;
  if (status === EntryStatus.REWATCHING) return { ...rest, rewatching: true };

  const rewatching =
    entry.rewatchStartedAt !== null &&
    entry.status !== EntryStatus.DROPPED &&
    (!isMovie || entry.status === EntryStatus.COMPLETED);
  return status === EntryStatus.DROPPED && rewatching
    ? { ...rest, rewatching: false }
    : dto;
}

/** When a rewatch logged by hand ended: null when the viewer can't tell. */
const dateOf = ({ finishedAt }: AddMovieReplayDto): Date | null =>
  finishedAt === null ? null : finishedAt ? new Date(finishedAt) : new Date();

/** A film put back to watch, then marked seen: seen once more. */
const seenAgain = (
  entry: { status: string; rewatchStartedAt: Date | null },
  { status }: { status?: string },
): boolean =>
  entry.rewatchStartedAt !== null &&
  entry.status === EntryStatus.COMPLETED &&
  status === EntryStatus.COMPLETED;

/** A film to see again: only one already seen, until it no longer is. */
function movieRewatch(
  entry: { status: string; rewatchStartedAt: Date | null },
  { rewatching, status }: UpdateEntryDto,
): Date | null | undefined {
  if (rewatching === false || (status && status !== EntryStatus.COMPLETED))
    return null;
  if (!rewatching) return undefined;

  if (entry.status !== EntryStatus.COMPLETED) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.LibraryRewatchNotFinished,
    );
  }

  return entry.rewatchStartedAt ?? new Date();
}

/**
 * A user's media library: adding, listing, editing and deleting entries, the
 * pile, bulk edits and film replays. Episode watches are MediaEpisodesService's.
 */
@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaItemService: MediaItemService,
    private readonly ageGate: AgeGateService,
    private readonly ratings: RatingService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListItemService,
    private readonly progress: MediaProgressService,
    private readonly episodes: MediaEpisodesService,
    private readonly mediaBrowse: MediaBrowseService,
  ) {}

  /** First touch of a media persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertEntryDto,
  ): Promise<LibraryEntryResponseDto> {
    const mediaItem = await this.mediaItemService.upsertFromSource(
      dto.source,
      dto.sourceId,
      dto.type,
    );

    if (mediaItem.isAdult) {
      const allowAdult = await this.ageGate.allowsAdultContent(userId);
      this.ageGate.assertAdultAllowed(true, allowAdult);
    }

    if (
      dto.status === "COMPLETED" ||
      (dto.rating !== null && dto.rating !== undefined)
    ) {
      await assertMediaReleased(this.prisma, mediaItem.id);
    }

    const before = await this.prisma.mediaEntry.findUnique({
      where: { userId_mediaItemId: { userId, mediaItemId: mediaItem.id } },
      select: { status: true, favorite: true, rewatchStartedAt: true },
    });
    const isMovie = mediaItem.type === MediaType.MOVIE;
    const { status, ...rewatch } = before
      ? readStatus({ status: dto.status }, before, isMovie)
      : { status: dto.status };

    if (before && !isMovie) {
      await this.changeSeriesStatus(
        userId,
        { mediaItemId: mediaItem.id },
        { status, ...rewatch },
      );
    }

    const changes = {
      status,
      notes: dto.notes,
      favorite: dto.favorite,
    };
    const entry = await retryAfterUniqueRace(() =>
      this.prisma.mediaEntry.upsert({
        where: { userId_mediaItemId: { userId, mediaItemId: mediaItem.id } },
        update: {
          ...changes,
          rewatchStartedAt:
            before && isMovie
              ? movieRewatch(before, { status, ...rewatch })
              : undefined,
        },
        create: { userId, mediaItemId: mediaItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

    if (before && isMovie && seenAgain(before, dto))
      await this.addReplay(userId, entry.id, {});

    entry.finishedAt = await this.progress.syncFinishedAt(
      userId,
      mediaItem.id,
      mediaItem.type,
    );

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.MEDIA,
        targetType: WorkTargetType.MEDIA,
        targetId: mediaItem.id,
      },
      before,
      entry,
    );

    if (before === null) {
      const count = await this.prisma.mediaEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.MEDIA, entry.id, count === 1),
      );
    }

    if (
      await this.publishFilmCompletion(userId, mediaItem.type, before, entry)
    ) {
      await this.progress.publishSagaIfCompleted(userId, entry.mediaItemId);
    }

    // The /10 rating lives in Review (the single source of truth).
    if (dto.rating !== undefined) {
      await this.ratings.setRating(
        userId,
        WorkTargetType.MEDIA,
        mediaItem.id,
        dto.rating,
      );
    }

    // add_title/mark_complete are two of the onboarding checklist's steps
    // (see OnboardingService) — pushed unconditionally rather than checking
    // whether onboarding is even still in progress first, since that check
    // would cost as much as the emit is worth avoiding.
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return this.progress.entryDto(
      userId,
      entry,
      await this.ratings.getRating(userId, WorkTargetType.MEDIA, mediaItem.id),
    );
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdateEntriesBody,
    acceptLanguage?: string,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const { ids, next } = await this.mediaBrowse.bulkTargetIds(
      userId,
      dto,
      acceptLanguage,
    );
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId, id: { in: ids } },
      orderBy: RECENTLY_UPDATED_FIRST,
      select: {
        ...STATUS_SELECT,
        id: true,
        mediaItemId: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
        mediaItem: {
          select: {
            ...STATUS_SELECT.mediaItem.select,
            movieReleaseDates: true,
          },
        },
      },
    });
    const announced = await announcedEpisodes(
      this.prisma,
      userId,
      entries.map((e) => e.mediaItemId),
    );
    const mediaOf = new Map(entries.map((e) => [e.id, e.mediaItem]));

    const result = await applyBulkUpdate(
      entries.map((e) => ({
        id: e.id,
        itemId: e.mediaItemId,
        status: entryStatus(e, announced),
        favorite: e.favorite,
        ownershipStatus: e.ownershipStatus,
        ownershipSource: e.ownershipSource,
      })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateEntryDto),
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "MEDIA", itemId),
        setStatus: async (entry, status) => {
          const media = mediaOf.get(entry.id)!;

          if (media.type !== MediaType.MOVIE)
            return this.setSeriesStatus(userId, entry, media.type, status);
          // Seeing a film again is a wish, not where it stands.
          if (status === EntryStatus.REWATCHING) return false;

          // An unreleased film in the selection is passed over, not the whole
          // batch failed on it (as games).
          if (status === EntryStatus.COMPLETED && isMovieItemUpcoming(media))
            return false;

          await this.updateEntry(userId, entry.id, {
            status,
          } as UpdateEntryDto);
          return true;
        },
      },
    );
    return { ...result, next };
  }

  /**
   * One series of a bulk change, passed over (false) where the status can't be
   * reached from the one it has.
   */
  private async setSeriesStatus(
    userId: string,
    entry: { id: string; itemId: string; status: string },
    type: MediaType,
    status: string,
  ): Promise<boolean> {
    const isSeen =
      entry.status === EntryStatus.COMPLETED ||
      entry.status === EntryStatus.UP_TO_DATE;

    // A series is complete once its episodes are watched: every aired one gets
    // marked, as the season buttons do, and the status follows.
    if (status === EntryStatus.COMPLETED) {
      if (isSeen) return false;

      if (entry.status === EntryStatus.DROPPED) {
        await this.updateEntry(userId, entry.id, {
          status: EntryStatus.WATCHING,
        });
      }

      return this.episodes.watchAllAired(userId, entry.itemId, type);
    }

    const reachable =
      status === EntryStatus.REWATCHING
        ? isSeen
        : entry.status !== EntryStatus.COMPLETED;
    if (!reachable) return false;

    await this.updateEntry(userId, entry.id, {
      status: status as EntryStatus,
    });
    return true;
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
    acceptLanguage?: string,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkTarget(target);
    const { ids, next } = await this.mediaBrowse.bulkTargetIds(
      userId,
      target,
      acceptLanguage,
    );
    const result = await applyToEntries(ids, async (id) => {
      await this.deleteEntry(userId, id);
      return true;
    });
    return { ...result, next };
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdateEntryDto,
    acceptLanguage?: string,
  ): Promise<LibraryEntryResponseDto> {
    const owned = await this.progress.assertEntryOwnership(userId, entryId);
    const { type } = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: owned.mediaItemId },
      select: { type: true },
    });
    const isMovie = type === MediaType.MOVIE;
    dto = readStatus(dto, owned, isMovie);

    if (
      dto.status === "COMPLETED" ||
      (dto.rating !== null && dto.rating !== undefined) ||
      (dto.startedAt !== null && dto.startedAt !== undefined) ||
      (dto.finishedAt !== null && dto.finishedAt !== undefined)
    ) {
      await assertMediaReleased(this.prisma, owned.mediaItemId);
    }

    if (!isMovie) await this.changeSeriesStatus(userId, owned, dto);
    else if (seenAgain(owned, dto)) await this.addReplay(userId, entryId, {});

    let reminder: {
      movieReleaseReminderAt?: Date | null;
      movieReleaseRegion?: string | null;
    } = {};

    if (dto.movieReleaseAlertsEnabled !== undefined) {
      const region = await this.progress.movieRegion(userId, acceptLanguage);
      reminder = {
        movieReleaseReminderAt: dto.movieReleaseAlertsEnabled
          ? (owned.movieReleaseReminderAt ?? new Date())
          : null,
        movieReleaseRegion: dto.movieReleaseAlertsEnabled ? region : null,
      };
    }

    const before = owned;

    const entry = await this.prisma.mediaEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        ...reminder,
        notes: dto.notes,
        favorite: dto.favorite,
        startedAt:
          dto.startedAt === undefined ? undefined : toDateOrNull(dto.startedAt),
        finishedAt:
          dto.finishedAt === undefined
            ? undefined
            : toDateOrNull(dto.finishedAt),
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: ownershipSourceUpdate(owned.ownershipStatus, dto),
        ...loanUpdate(owned, dto),
        episodeAlertsMuted: dto.episodeAlertsMuted,
        rewatchStartedAt: isMovie ? movieRewatch(owned, dto) : undefined,
      },
      include: ENTRY_INCLUDE,
    });

    // Only auto-derive when the caller didn't explicitly set finishedAt
    // themselves (e.g. a future manual-date editor).
    if (dto.finishedAt === undefined) {
      entry.finishedAt = await this.progress.syncFinishedAt(
        userId,
        entry.mediaItemId,
        entry.mediaItem.type,
      );
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.MEDIA,
        targetType: WorkTargetType.MEDIA,
        targetId: entry.mediaItemId,
      },
      before,
      entry,
    );

    if (
      await this.publishFilmCompletion(
        userId,
        entry.mediaItem.type,
        before,
        entry,
      )
    ) {
      await this.progress.publishSagaIfCompleted(userId, entry.mediaItemId);
    }

    if (dto.rating !== undefined) {
      await this.ratings.setRating(
        userId,
        WorkTargetType.MEDIA,
        entry.mediaItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return this.progress.entryDto(
      userId,
      entry,
      await this.ratings.getRating(
        userId,
        WorkTargetType.MEDIA,
        entry.mediaItemId,
      ),
    );
  }

  /** What a status or rewatch change means for a series, refused if it can't. */
  private async changeSeriesStatus(
    userId: string,
    { mediaItemId }: { mediaItemId: string },
    dto: UpdateEntryDto,
  ): Promise<void> {
    if (dto.rewatching) {
      await this.progress.startSeriesRewatch(
        userId,
        mediaItemId,
        dto.rewatchFromWatchId,
      );
    } else if (dto.rewatching === false) {
      await this.progress.endSeriesRewatch(
        userId,
        mediaItemId,
        dto.rewatchDone === true,
      );
    }

    if (
      dto.status === EntryStatus.DROPPED &&
      (await this.effectiveStatus(userId, mediaItemId)) ===
        EntryStatus.COMPLETED
    ) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.LibraryDropFinished,
      );
    }
  }

  private async effectiveStatus(
    userId: string,
    mediaItemId: string,
  ): Promise<EntryStatus> {
    const [entry, announced] = await Promise.all([
      this.prisma.mediaEntry.findUniqueOrThrow({
        where: { userId_mediaItemId: { userId, mediaItemId } },
        select: STATUS_SELECT,
      }),
      announcedEpisodes(this.prisma, userId, [mediaItemId]),
    ]);
    return entryStatus(entry, announced);
  }

  /**
   * Removing a work wipes everything the user attached to it, not just the
   * entry row itself: watches/reviews/comments key off (userId, targetId)
   * rather than the entry, so they'd otherwise survive re-adding the same
   * work later. `notes`/`ownershipStatus`/`ownershipSource` are plain
   * columns on the entry itself and need no separate cleanup. Comments are
   * soft-deleted (same tombstone as a manual delete) rather than hard
   * removed, so replies from other users stay attached instead of cascading
   * away. targetId alone is enough to scope every table below — cuids are
   * globally unique, so there's no need to also filter by targetType.
   */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const entry = await this.progress.assertEntryOwnership(userId, entryId);

    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId: entry.mediaItemId },
      select: { id: true, episodes: { select: { id: true } } },
    });
    const episodeIds = seasons.flatMap((s) => s.episodes.map((e) => e.id));
    const targetIds = [
      entry.mediaItemId,
      ...seasons.map((s) => s.id),
      ...episodeIds,
    ];

    // Loaded before the transaction so revokeBySource has something to work
    // with once the watches are gone. XP writes never happen inside a
    // $transaction: no side effect in the lock.
    const watches = await this.prisma.episodeWatch.findMany({
      where: { userId, episodeId: { in: episodeIds } },
      select: { id: true },
    });
    // Same reason: the transaction below deletes these Reviews outright
    // (not via RatingService/ReviewService, which handle their own XP
    // revocation) — WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED would
    // otherwise linger until the next nightly reconciliation.
    const reviews = await this.prisma.review.findMany({
      where: { userId, targetId: { in: targetIds } },
      select: { id: true },
    });
    // Same again for a movie's rewatches: they cascade with the entry, and
    // MOVIE_REPLAYED is anchored to each one, not to the entry.
    const replays = await this.prisma.movieReplay.findMany({
      where: { mediaEntryId: entryId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      this.prisma.episodeWatch.deleteMany({
        where: { userId, episodeId: { in: episodeIds } },
      }),
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.MEDIA, WorkTargetType.SEASON, WorkTargetType.EPISODE],
        targetIds,
      ),
      this.prisma.mediaEntry.delete({ where: { id: entryId } }),
    ]);

    // The entry itself (`MediaEntry`) anchors MOVIE_WATCHED and
    // SERIES_COMPLETED alike: deleting a whole entry takes back every reason
    // filed under it, unlike unwatching a single season or episode.
    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.MEDIA, entryId, [
        { model: "EpisodeWatch", ids: watches.map((w) => w.id) },
        { model: "MediaEntry", ids: [entryId] },
        { model: "Season", ids: seasons.map((s) => s.id) },
        { model: "MovieReplay", ids: replays.map((r) => r.id) },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );
  }

  /**
   * Publishes a film marked seen or no longer seen (gamification pays
   * MOVIE_WATCHED, or takes it back). A series completes through its episodes, never its status. Resolves
   * whether it was newly seen.
   */
  private async publishFilmCompletion(
    userId: string,
    type: string,
    before: { status: string } | null,
    entry: { id: string; status: string },
  ): Promise<boolean> {
    if (type !== "MOVIE") return false;

    return publishCompletionChange(
      this.eventBus,
      { userId, domain: Domain.MEDIA, entryId: entry.id },
      before?.status === EntryStatus.COMPLETED,
      entry.status === EntryStatus.COMPLETED,
    );
  }

  /**
   * Log a completed rewatch (a completion beyond the entry's first one). A
   * series' own rewatches are counted as they end (`endFinishedRewatches`):
   * here the viewer adds one from before. A dated one, whatever the type, is
   * history put straight: no XP, nothing in the feed.
   */
  async addReplay(
    userId: string,
    entryId: string,
    dto: AddMovieReplayDto,
  ): Promise<LibraryEntryResponseDto> {
    const entry = await this.progress.assertEntryOwnership(userId, entryId);
    assertWatchDateNotFuture(dto.finishedAt);
    const media = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: entry.mediaItemId },
      select: { type: true },
    });

    if (media.type !== "MOVIE")
      return this.addSeriesRewatch(userId, entry, dto);

    await assertMediaReleased(this.prisma, entry.mediaItemId);

    const replay = await this.prisma.movieReplay.create({
      data: {
        mediaEntryId: entryId,
        finishedAt: dateOf(dto),
      },
    });
    if (dto.finishedAt !== undefined)
      return this.mediaBrowse.getEntry(userId, entryId);

    await this.eventBus.emitAsync(
      FilmReplayLoggedEvent.NAME,
      new FilmReplayLoggedEvent(userId, replay.id, entry.mediaItemId),
    );

    if (entry.rewatchStartedAt) {
      await this.prisma.mediaEntry.update({
        where: { id: entryId },
        data: { rewatchStartedAt: null },
      });
    }

    return this.mediaBrowse.getEntry(userId, entryId);
  }

  private async addSeriesRewatch(
    userId: string,
    entry: { id: string },
    dto: AddMovieReplayDto,
  ): Promise<LibraryEntryResponseDto> {
    const { timesSeen } = await this.mediaBrowse.getEntry(userId, entry.id);

    if (timesSeen === 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.LibraryRewatchNotFinished,
      );
    }

    await this.prisma.seriesRewatch.create({
      data: {
        mediaEntryId: entry.id,
        finishedAt: dateOf(dto),
      },
    });
    return this.mediaBrowse.getEntry(userId, entry.id);
  }

  /** A film's replay, or a series' rewatch. */
  async deleteReplay(userId: string, replayId: string): Promise<void> {
    const rewatch = await this.prisma.seriesRewatch.findUnique({
      where: { id: replayId },
      select: { mediaEntry: { select: { userId: true } } },
    });

    if (rewatch) {
      return deleteOwnedReplay({
        userId,
        replayId,
        // A series' rewatch earns nothing by itself.
        revoke: () => Promise.resolve(),
        findOwnerId: () => Promise.resolve(rewatch.mediaEntry.userId),
        remove: () =>
          this.prisma.seriesRewatch.delete({ where: { id: replayId } }),
      });
    }

    await deleteOwnedReplay({
      userId,
      replayId,
      revoke: () =>
        this.eventBus.emitAsync(
          FilmReplayRemovedEvent.NAME,
          new FilmReplayRemovedEvent(userId, replayId),
        ),
      findOwnerId: async () =>
        (
          await this.prisma.movieReplay.findUnique({
            where: { id: replayId },
            select: { mediaEntry: { select: { userId: true } } },
          })
        )?.mediaEntry.userId ?? null,
      remove: () => this.prisma.movieReplay.delete({ where: { id: replayId } }),
    });
  }
}
