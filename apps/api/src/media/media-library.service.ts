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
      select: { status: true, favorite: true },
    });

    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
    };
    const entry = await retryAfterUniqueRace(() =>
      this.prisma.mediaEntry.upsert({
        where: { userId_mediaItemId: { userId, mediaItemId: mediaItem.id } },
        update: changes,
        create: { userId, mediaItemId: mediaItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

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
        id: true,
        mediaItemId: true,
        status: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
        mediaItem: {
          select: { type: true, status: true, movieReleaseDates: true },
        },
      },
    });
    const mediaOf = new Map(entries.map((e) => [e.id, e.mediaItem]));

    const result = await applyBulkUpdate(
      entries.map((e) => ({
        id: e.id,
        itemId: e.mediaItemId,
        status: e.status,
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

          // A series is complete once its episodes are watched: every aired
          // one gets marked, as the season buttons do, and the status follows.
          if (
            status === EntryStatus.COMPLETED &&
            media.type !== MediaType.MOVIE
          ) {
            if (entry.status === EntryStatus.UP_TO_DATE) return false;
            return this.episodes.watchAllAired(
              userId,
              entry.itemId,
              media.type as MediaType,
            );
          }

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

    if (
      dto.status === "COMPLETED" ||
      (dto.rating !== null && dto.rating !== undefined) ||
      (dto.startedAt !== null && dto.startedAt !== undefined) ||
      (dto.finishedAt !== null && dto.finishedAt !== undefined)
    ) {
      await assertMediaReleased(this.prisma, owned.mediaItemId);
    }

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
        rewatchStartedAt: await this.progress.rewatchStartedAtFor(
          userId,
          owned,
          dto.rewatching,
          dto.rewatchFromWatchId,
        ),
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

    if (dto.rewatching) {
      // Every episode may already have been marked seen again.
      await this.progress.endFinishedRewatches(userId, [entry.mediaItemId]);
      return this.mediaBrowse.getEntry(userId, entryId);
    }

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
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : undefined,
      },
    });
    if (dto.finishedAt) return this.mediaBrowse.getEntry(userId, entryId);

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
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : new Date(),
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
