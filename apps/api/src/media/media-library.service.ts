import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  isDormant,
  isGhost,
  MEDIA_FILTER_STATUSES,
  MEDIA_SORT_KEYS,
  MEDIA_SYNTHETIC_STATUS,
  type MediaSortKey,
  type PagedResult,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  EntryStatus,
  MediaType,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import {
  episodesTimeLeft,
  isRuntimeKnown,
  runtimeFor,
} from "@loomkeep/shared/rules";

import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import { EventsGateway } from "../events/events.gateway";
import {
  addToList,
  applyBulkUpdate,
  applyToEntries,
  assertBulkTarget,
  assertBulkUpdate,
  splitBatch,
} from "../work/bulk-entries.util";
import {
  assertEntryOwnership,
  deleteOwnedReplay,
  listEntryPage,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
} from "../work/entry-lifecycle.util";
import { MediaItemService } from "./media-item.service";
import { FilmReplayLoggedEvent, FilmReplayRemovedEvent } from "./media.events";
import { assertMediaReleased, isMovieItemUpcoming } from "./movie-release.util";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import { summarizePile } from "../stats/pile.util";
import { AgeGateService } from "../users/age-gate.service";
import {
  loanUpdate,
  loanWhere,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import {
  EntryAddedEvent,
  EntryCompletedEvent,
  EntryRemovedEvent,
  EntryStatusChangedEvent,
} from "../work/entry.events";
import { AddMovieReplayDto } from "./dto/add-movie-replay.dto";
import type { BulkUpdateEntriesBody } from "./dto/bulk-update-entries.dto";
import { UpdateEntryDto } from "./dto/update-entry.dto";
import { UpsertEntryDto } from "./dto/upsert-entry.dto";
import { deriveStatus, normalizeAiringFinished } from "./status.util";
import { offeredBy } from "./streaming-offers.util";

import type { PileSummaryResponseDto } from "../stats/dto/pile-summary-response.dto";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import { airedWhere } from "./airing-status.util";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import type { TrackedMediaResponseDto } from "./dto/tracked-media-response.dto";
import {
  compareMediaEntries,
  ENTRY_INCLUDE,
  ListEntriesFilters,
  materializedProgress,
  MEDIA_ROW_SELECT,
  MediaRow,
  type PileTitle,
} from "./media-entries.util";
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
    private readonly reviews: ReviewService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListService,
    private readonly progress: MediaProgressService,
    private readonly episodes: MediaEpisodesService,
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

    await this.publishStatusChange(userId, mediaItem.id, before, entry);

    if (before === null) {
      const count = await this.prisma.mediaEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.MEDIA, entry.id, count === 1),
      );
    }

    if (await this.publishFilmWatched(userId, mediaItem.type, before, entry)) {
      await this.progress.publishSagaIfCompleted(userId, entry.mediaItemId);
    }

    // The /10 rating lives in Review (the single source of truth).
    if (dto.rating !== undefined) {
      await this.reviews.setRating(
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

    return this.progress.toEntryDto(
      entry,
      await this.progress.computeProgress(
        userId,
        mediaItem.id,
        entry.rewatchStartedAt,
      ),
      await this.progress.lastWatchedAt(userId, mediaItem.id),
      await this.reviews.getRating(userId, WorkTargetType.MEDIA, mediaItem.id),
    );
  }

  /**
   * Media can't let Postgres pick the page: the status is derived from watch
   * progress, the default sort is the last viewing, and the search matches
   * the translated title. Every entry is ranked on a light row instead, from
   * the progress materialized on it — only the page gets the full progress
   * (next episode included) and the full DTO.
   */
  async listEntries(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<PagedResult<LibraryEntryResponseDto>> {
    const { rows, keep } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );

    return listEntryPage(filters, {
      sortKeys: MEDIA_SORT_KEYS,
      defaultSort: "recent",
      compare: compareMediaEntries,
      rows,
      keep,
      load: async (ids) => {
        const entries = await this.prisma.mediaEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const mediaItemIds = entries.map((e) => e.mediaItemId);
        const [ratings, progressByMedia, titles] = await Promise.all([
          this.reviews.getRatings(userId, WorkTargetType.MEDIA, mediaItemIds),
          this.progress.computeProgressBatch(
            userId,
            mediaItemIds,
            new Map(
              entries.flatMap((e) =>
                e.rewatchStartedAt ? [[e.mediaItemId, e.rewatchStartedAt]] : [],
              ),
            ),
          ),
          this.titlesIn(mediaItemIds, filters.lang),
        ]);
        return entries.map((entry) => {
          const p = progressByMedia.get(entry.mediaItemId);
          return this.progress.toEntryDto(
            entry,
            p?.progress ?? null,
            p?.lastWatchedAt ?? null,
            ratings.get(entry.mediaItemId) ?? null,
            titles.get(entry.mediaItemId),
          );
        });
      },
    });
  }

  /**
   * What's left to watch among the entries the library list would show under
   * the same filters (UX-02): planned titles in full, plus the aired,
   * unwatched episodes of what's in progress. Specials (season 0) never
   * count, as for progress. A title with no known length falls back to the
   * per-type default, flagged as an estimate — same rule as the stats.
   */
  async getPile(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<PileSummaryResponseDto> {
    return summarizePile(
      "MINUTES",
      await this.pileItems(
        userId,
        filters,
        await this.servicesWhere(userId, filters),
      ),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters. A dormant show counts as in progress too, as it filters.
   */
  async countStatuses(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const { rows, found, matches } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );
    const shown = (await rows("recent")).filter(found);
    return MEDIA_FILTER_STATUSES.map((status) => ({
      status,
      count: shown.filter((row) => matches(row, status)).length,
    }));
  }

  /**
   * Each title of the whole pile, with the minutes left on it: what the
   * subscriptions bilan splits by service. Same rules as `getPile`.
   */
  pileTitles(userId: string): Promise<PileTitle[]> {
    return this.pileItems(userId, {}, undefined);
  }

  private async pileItems(
    userId: string,
    filters: ListEntriesFilters,
    offered: Prisma.MediaItemWhereInput | undefined,
  ): Promise<PileTitle[]> {
    const { rows, keep } = this.filteredRows(userId, filters, offered);
    const pileIds = (await rows("recent"))
      .filter(
        (row) =>
          keep(row) &&
          (row.status === EntryStatus.PLANNED ||
            row.status === EntryStatus.WATCHING),
      )
      .map((row) => row.id);
    const entries = await this.prisma.mediaEntry.findMany({
      where: { id: { in: pileIds } },
      select: {
        mediaItemId: true,
        mediaItem: { select: { type: true, runtimeMin: true } },
      },
    });
    const now = new Date();
    const episodes = await this.prisma.episode.findMany({
      where: {
        season: {
          number: { not: 0 },
          mediaItemId: {
            in: entries
              .filter((e) => e.mediaItem.type !== MediaType.MOVIE)
              .map((e) => e.mediaItemId),
          },
        },
        ...airedWhere(now),
        watches: { none: { userId } },
      },
      select: { runtimeMin: true, season: { select: { mediaItemId: true } } },
    });
    const episodesByMedia = new Map<string, typeof episodes>();

    for (const episode of episodes) {
      const id = episode.season.mediaItemId;
      const group = episodesByMedia.get(id);
      if (group) group.push(episode);
      else episodesByMedia.set(id, [episode]);
    }

    return entries.map(({ mediaItemId, mediaItem }) => {
      if (mediaItem.type === MediaType.MOVIE) {
        return {
          mediaItemId,
          amount: runtimeFor(mediaItem.type, mediaItem.runtimeMin),
          estimated: !isRuntimeKnown(null, mediaItem.runtimeMin),
        };
      }

      const left = episodesByMedia.get(mediaItemId) ?? [];
      const remaining = episodesTimeLeft(
        mediaItem.type,
        mediaItem.runtimeMin,
        left,
      );
      return {
        mediaItemId,
        amount: remaining.minutes,
        estimated: remaining.estimated,
      };
    });
  }

  /** "On my services": the titles one of the user's services includes. */
  private async servicesWhere(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<Prisma.MediaItemWhereInput | undefined> {
    if (!filters.onMyServices) return undefined;
    return offeredBy(
      await this.progress.myServices(userId, filters.acceptLanguage),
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
    const { ids, next } = await this.bulkTargetIds(userId, dto, acceptLanguage);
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
    const { ids, next } = await this.bulkTargetIds(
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

  /**
   * The user's own picks, or one batch of the entries the list shows under
   * the filters (see BULK_FILTER_BATCH), by id after `after`.
   */
  private async bulkTargetIds(
    userId: string,
    target: BulkEntriesTargetBody,
    acceptLanguage: string | undefined,
  ): Promise<{ ids: string[]; next: string | null }> {
    if (!target.filters) {
      const owned = await this.prisma.mediaEntry.findMany({
        where: { userId, id: { in: target.ids ?? [] } },
        select: { id: true },
      });
      return { ids: owned.map((e) => e.id), next: null };
    }

    const filters = { ...target.filters, acceptLanguage };
    const { rows, keep } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );
    const after = target.after;
    const matching = (await rows("recent"))
      .filter(keep)
      .filter((row) => after === undefined || row.id > after)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const { batch, next } = splitBatch(matching, target);
    return { ids: batch.map((row) => row.id), next };
  }

  /**
   * Media can't let Postgres filter everything: the status is derived from
   * watch progress and the search matches the translated title. Every entry
   * is read as a light row, its progress counted in SQL, then `keep` applies
   * what SQL couldn't — shared by the list and the pile so the header's
   * figure always covers exactly what the list shows.
   */
  private filteredRows(
    userId: string,
    filters: ListEntriesFilters,
    offered: Prisma.MediaItemWhereInput | undefined,
  ) {
    const q = searchTerm(filters)?.toLowerCase();
    const byType =
      filters.types && filters.types.length > 0
        ? { type: { in: filters.types } }
        : undefined;
    const where: Prisma.MediaEntryWhereInput = {
      userId,
      favorite: filters.favorite ? true : undefined,
      ...loanWhere(filters.loan),
      mediaItem: byType || offered ? { ...byType, ...offered } : undefined,
    };
    const statuses = filters.statuses ?? [];

    const rows = async (sort: MediaSortKey): Promise<MediaRow[]> => {
      const entries = await this.prisma.mediaEntry.findMany({
        where,
        orderBy: RECENTLY_UPDATED_FIRST,
        select: MEDIA_ROW_SELECT,
      });
      const ids = entries.map((e) => e.mediaItemId);
      const [ratings, titles] = await Promise.all([
        sort === "rating"
          ? this.reviews.getRatings(userId, WorkTargetType.MEDIA, ids)
          : new Map<string, number>(),
        q || sort === "title"
          ? this.titlesIn(ids, filters.lang)
          : new Map<string, string>(),
      ]);

      return entries.map((entry) => {
        const progress = materializedProgress(entry);
        // Same fallback as toEntryDto: a movie has no episode watches.
        const lastWatchedAt = entry.lastWatchedAt ?? entry.finishedAt;
        return {
          id: entry.id,
          status: deriveStatus(
            entry.mediaItem.type,
            progress,
            normalizeAiringFinished(entry.mediaItem.status),
            entry.status,
            !!entry.rewatchStartedAt,
          ),
          rating: ratings.get(entry.mediaItemId) ?? null,
          startedAt: entry.startedAt?.toISOString() ?? null,
          finishedAt: entry.finishedAt?.toISOString() ?? null,
          createdAt: entry.createdAt.toISOString(),
          lastWatchedAt: lastWatchedAt?.toISOString() ?? null,
          mediaItem: {
            title: titles.get(entry.mediaItemId) ?? entry.mediaItem.title,
            releaseDate: entry.mediaItem.releaseDate?.toISOString() ?? null,
          },
          progress,
        };
      });
    };

    // "DORMANT" and "GHOST" are synthetic refinements of WATCHING.
    const matches = (row: MediaRow, s: string) =>
      s === MEDIA_SYNTHETIC_STATUS.DORMANT
        ? isDormant(row)
        : s === MEDIA_SYNTHETIC_STATUS.GHOST
          ? isGhost(row)
          : row.status === s;
    const found = (row: MediaRow) =>
      !q || row.mediaItem.title.toLowerCase().includes(q);
    const keep = (row: MediaRow) =>
      (statuses.length === 0 || statuses.some((s) => matches(row, s))) &&
      found(row);

    return { rows, keep, found, matches };
  }

  private titlesIn(
    mediaItemIds: string[],
    lang: string | undefined,
  ): Promise<Map<string, string>> {
    return lang
      ? this.mediaItemService.translatedTitles(mediaItemIds, lang)
      : Promise.resolve(new Map<string, string>());
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<LibraryEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.mediaEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return this.progress.toEntryDto(
      entry,
      await this.progress.computeProgress(
        userId,
        entry.mediaItemId,
        entry.rewatchStartedAt,
      ),
      await this.progress.lastWatchedAt(userId, entry.mediaItemId),
      await this.reviews.getRating(
        userId,
        WorkTargetType.MEDIA,
        entry.mediaItemId,
      ),
    );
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

    await this.publishStatusChange(userId, entry.mediaItemId, before, entry);

    if (
      await this.publishFilmWatched(userId, entry.mediaItem.type, before, entry)
    ) {
      await this.progress.publishSagaIfCompleted(userId, entry.mediaItemId);
    }

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.MEDIA,
        entry.mediaItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return this.progress.toEntryDto(
      entry,
      await this.progress.computeProgress(
        userId,
        entry.mediaItemId,
        entry.rewatchStartedAt,
      ),
      await this.progress.lastWatchedAt(userId, entry.mediaItemId),
      await this.reviews.getRating(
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
    // (not via ReviewService.setRating/remove, which handle their own XP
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

  /** Tells social what a write did to the entry's status and favourite. */
  private async publishStatusChange(
    userId: string,
    mediaItemId: string,
    before: { status: string; favorite: boolean } | null,
    after: { status: string; favorite: boolean },
  ): Promise<void> {
    await this.eventBus.emitAsync(
      EntryStatusChangedEvent.NAME,
      new EntryStatusChangedEvent(
        {
          userId,
          domain: Domain.MEDIA,
          targetType: WorkTargetType.MEDIA,
          targetId: mediaItemId,
        },
        {
          prevStatus: before?.status ?? null,
          nextStatus: after.status,
          prevFavorite: before?.favorite ?? false,
          nextFavorite: after.favorite,
        },
      ),
    );
  }

  /**
   * Publishes a film newly marked seen (gamification pays MOVIE_WATCHED).
   * A series completes through its episodes, never its status. Resolves
   * whether it was one.
   */
  private async publishFilmWatched(
    userId: string,
    type: string,
    before: { status: string } | null,
    entry: { id: string; status: string },
  ): Promise<boolean> {
    if (
      type !== "MOVIE" ||
      before?.status === "COMPLETED" ||
      entry.status !== "COMPLETED"
    ) {
      return false;
    }

    await this.eventBus.emitAsync(
      EntryCompletedEvent.NAME,
      new EntryCompletedEvent(userId, Domain.MEDIA, entry.id),
    );
    return true;
  }

  /**
   * Every work the user tracks, with its effective status — the same
   * derivation as the library list, from the materialized progress of each
   * entry. See MediaLibraryController.listTracked.
   */
  async trackedStatuses(userId: string): Promise<TrackedMediaResponseDto[]> {
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId },
      select: {
        status: true,
        watchedEpisodes: true,
        rewatchStartedAt: true,
        mediaItem: {
          select: {
            type: true,
            status: true,
            episodeCount: true,
            canonicalSource: true,
            externalIds: { select: { source: true, externalId: true } },
          },
        },
      },
    });

    return entries.flatMap((entry) => {
      const { mediaItem } = entry;
      const sourceId = canonicalExternalId(mediaItem, mediaItem.externalIds);
      if (!sourceId) return [];
      return [
        {
          type: mediaItem.type as MediaType,
          sourceId,
          status: deriveStatus(
            mediaItem.type,
            materializedProgress(entry),
            normalizeAiringFinished(mediaItem.status),
            entry.status,
            !!entry.rewatchStartedAt,
          ),
        },
      ];
    });
  }

  /**
   * Log a completed rewatch (a completion beyond the entry's first one).
   * Movies only — series/anime rewatches are tracked per-episode via
   * EpisodeWatch instead.
   */
  async addReplay(
    userId: string,
    entryId: string,
    dto: AddMovieReplayDto,
  ): Promise<LibraryEntryResponseDto> {
    const entry = await this.progress.assertEntryOwnership(userId, entryId);
    const media = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: entry.mediaItemId },
      select: { type: true },
    });

    if (media.type !== "MOVIE") {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryReplayNotMovie,
      );
    }

    await assertMediaReleased(this.prisma, entry.mediaItemId);

    const replay = await this.prisma.movieReplay.create({
      data: {
        mediaEntryId: entryId,
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : undefined,
      },
    });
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

    return this.getEntry(userId, entryId);
  }

  async deleteReplay(userId: string, replayId: string): Promise<void> {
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
