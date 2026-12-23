import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  CreatorSource,
  MUSIC_SORT_KEYS,
  type MusicSortKey,
  type PagedResult,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  MusicOwnershipStatus,
  type MusicSource,
  MusicStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";

import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type {
  MusicStatus as DbMusicStatus,
  MusicExternalId,
  MusicItem,
  Prisma,
} from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull, utcDateKey, yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { compareTitles, timeMs } from "../common/sort.util";
import { EventsGateway } from "../events/events.gateway";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import type { PileSummaryResponseDto } from "../stats/dto/pile-summary-response.dto";
import { MUSIC_PILE_STATUSES, summarizePile } from "../stats/pile.util";
import {
  addToList,
  afterCursor,
  applyBulkUpdate,
  applyToEntries,
  assertBulkTarget,
  assertBulkUpdate,
  filterBatchQuery,
  splitBatch,
} from "../work/bulk-entries.util";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  assertEntryOwnership,
  deleteOwnedReplay,
  listEntryPage,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
  titleContains,
} from "../work/entry-lifecycle.util";
import {
  isLoanActive,
  LOAN_INCLUDE,
  loanFields,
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
import type { AddAlbumRelistenDto } from "./dto/add-album-relisten.dto";
import type { AddFavoriteTrackDto } from "./dto/add-favorite-track.dto";
import type { BulkUpdateMusicEntriesBody } from "./dto/bulk-update-music-entries.dto";
import type { MusicDetailResponseDto } from "./dto/music-detail-response.dto";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import type { MusicItemResponseDto } from "./dto/music-item-response.dto";
import { UpdateMusicEntryDto } from "./dto/update-music-entry.dto";
import { UpsertMusicEntryDto } from "./dto/upsert-music-entry.dto";
import { MusicItemService } from "./music-item.service";
import { assertAlbumReleased, isAlbumUpcoming } from "./music-release.util";
import {
  AlbumRelistenLoggedEvent,
  AlbumRelistenRemovedEvent,
} from "./music.events";

// Entries always need the album + its external IDs (canonical sourceId).
const ENTRY_INCLUDE = {
  musicItem: { include: { externalIds: true } },
  relistens: { orderBy: { finishedAt: "desc" } },
  favoriteTracks: { select: { recordingId: true } },
  ...LOAN_INCLUDE,
} satisfies Prisma.MusicEntryInclude;

type EntryWithAlbum = Prisma.MusicEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

const MUSIC_STATUS_SORT_ORDER = [
  "TO_LISTEN",
  "LISTENING",
  "LISTENED",
  "DROPPED",
] as const;

/** What ranking an album entry reads — a light slice of its DTO. */
type MusicRow = Pick<
  MusicEntryResponseDto,
  "id" | "status" | "rating" | "startedAt" | "finishedAt" | "createdAt"
> & {
  album: Pick<MusicItemResponseDto, "title" | "artists"> & {
    releaseDate: string | null;
  };
};

/** The shared list filters, plus the release types kept. */
export interface MusicListFilters extends ListEntriesFilters {
  albumTypes?: string[];
}

const MUSIC_ROW_SELECT = {
  id: true,
  musicItemId: true,
  status: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  musicItem: { select: { title: true, artists: true, releaseDate: true } },
} satisfies Prisma.MusicEntrySelect;

// The sorts on a stored column, which Postgres pages itself. Unset dates go
// last in the natural (newest first) order, where `timeMs` ranks them.
const MUSIC_SQL_SORTS: Partial<
  Record<
    MusicSortKey,
    (asc: boolean) => Prisma.MusicEntryOrderByWithRelationInput[]
  >
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  finished: (asc) => [
    {
      finishedAt: { sort: asc ? "asc" : "desc", nulls: asc ? "first" : "last" },
    },
  ],
  started: (asc) => [
    {
      startedAt: { sort: asc ? "asc" : "desc", nulls: asc ? "first" : "last" },
    },
  ],
  released: (asc) => [
    {
      musicItem: {
        releaseDate: {
          sort: asc ? "asc" : "desc",
          nulls: asc ? "first" : "last",
        },
      },
    },
  ],
};

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
function compareMusicEntries(
  sort: MusicSortKey,
  a: MusicRow,
  b: MusicRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.album.title, b.album.title, locale);
    case "artist":
      return compareTitles(
        a.album.artists[0] ?? "",
        b.album.artists[0] ?? "",
        locale,
      );
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "started":
      return timeMs(b.startedAt) - timeMs(a.startedAt);
    case "released":
      return timeMs(b.album.releaseDate) - timeMs(a.album.releaseDate);
    case "status":
      return (
        MUSIC_STATUS_SORT_ORDER.indexOf(a.status) -
        MUSIC_STATUS_SORT_ORDER.indexOf(b.status)
      );
    case "added":
      return b.createdAt.localeCompare(a.createdAt);
  }
}

@Injectable()
export class MusicLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly musicItemService: MusicItemService,
    private readonly reviews: ReviewService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListService,
  ) {}

  /**
   * Tells gamification and social what a write did (docs/adr/0004): the
   * status change always, and that the album was listened to when it just was.
   */
  private async publishWrite(
    userId: string,
    entry: {
      id: string;
      musicItemId: string;
      status: string;
      favorite: boolean;
    },
    before: { status: string; favorite: boolean } | null,
  ): Promise<void> {
    await this.eventBus.emitAsync(
      EntryStatusChangedEvent.NAME,
      new EntryStatusChangedEvent(
        {
          userId,
          domain: Domain.MUSIC,
          targetType: WorkTargetType.MUSIC,
          targetId: entry.musicItemId,
        },
        {
          prevStatus: before?.status ?? null,
          nextStatus: entry.status,
          prevFavorite: before?.favorite ?? false,
          nextFavorite: entry.favorite,
        },
      ),
    );

    if (
      before?.status !== MusicStatus.LISTENED &&
      entry.status === MusicStatus.LISTENED
    ) {
      await this.eventBus.emitAsync(
        EntryCompletedEvent.NAME,
        new EntryCompletedEvent(userId, Domain.MUSIC, entry.id),
      );
    }
  }

  /** First touch of an album persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertMusicEntryDto,
  ): Promise<MusicEntryResponseDto> {
    const musicItem = await this.musicItemService.upsertFromSource(
      dto.source,
      dto.sourceId,
    );

    if (
      (dto.status !== undefined && dto.status !== MusicStatus.TO_LISTEN) ||
      (dto.rating !== null && dto.rating !== undefined)
    ) {
      await assertAlbumReleased(this.prisma, musicItem.id);
    }

    const before = await this.prisma.musicEntry.findUnique({
      where: { userId_musicItemId: { userId, musicItemId: musicItem.id } },
      select: {
        status: true,
        favorite: true,
        startedAt: true,
        finishedAt: true,
        ownershipStatus: true,
      },
    });

    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
      ownershipStatus: dto.ownershipStatus,
      ownershipSource: ownershipSourceUpdate(
        before?.ownershipStatus ?? MusicOwnershipStatus.NONE,
        dto,
      ),
      // Dated on first listen, as games and books are on completion: the
      // "finished" sort and the year's stats read it.
      ...(dto.status === MusicStatus.LISTENED && !before?.finishedAt
        ? { finishedAt: new Date() }
        : {}),
      ...(dto.status === MusicStatus.LISTENING && !before?.startedAt
        ? { startedAt: new Date() }
        : {}),
    };
    const entry = await retryAfterUniqueRace(() =>
      this.prisma.musicEntry.upsert({
        where: { userId_musicItemId: { userId, musicItemId: musicItem.id } },
        update: changes,
        create: { userId, musicItemId: musicItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

    if (before === null) {
      const count = await this.prisma.musicEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.MUSIC, entry.id, count === 1),
      );
    }

    await this.publishWrite(userId, entry, before);

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.MUSIC,
        musicItem.id,
        dto.rating,
      );
    }

    // add_title/mark_complete are two of the onboarding checklist's steps
    // (see OnboardingService) — pushed unconditionally rather than checking
    // whether onboarding is even still in progress first, since that check
    // would cost as much as the emit is worth avoiding.
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(userId, WorkTargetType.MUSIC, musicItem.id),
    );
  }

  async listEntries(
    userId: string,
    filters: MusicListFilters,
  ): Promise<PagedResult<MusicEntryResponseDto>> {
    const where = this.entryWhere(userId, filters);
    const ratingsOf = (musicItemIds: string[]) =>
      this.reviews.getRatings(userId, WorkTargetType.MUSIC, musicItemIds);

    return listEntryPage(filters, {
      sortKeys: MUSIC_SORT_KEYS,
      defaultSort: "added",
      compare: compareMusicEntries,
      sqlSorts: MUSIC_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.musicEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.musicEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort) => {
        const rows = await this.prisma.musicEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: MUSIC_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.musicItemId))
            : new Map<string, number>();
        return rows.map((r) => ({
          id: r.id,
          status: r.status,
          rating: ratings.get(r.musicItemId) ?? null,
          startedAt: r.startedAt?.toISOString() ?? null,
          finishedAt: r.finishedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          album: {
            title: r.musicItem.title,
            artists: r.musicItem.artists,
            releaseDate: r.musicItem.releaseDate?.toISOString() ?? null,
          },
        }));
      },
      load: async (ids) => {
        const entries = await this.prisma.musicEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const ratings = await ratingsOf(entries.map((e) => e.musicItemId));
        return entries.map((e) =>
          toEntryDto(e, ratings.get(e.musicItemId) ?? null),
        );
      },
    });
  }

  /**
   * What's left to listen to among the entries the list would show under the
   * same filters (UX-02). An album with no known length is left out of the
   * total, and `counted` says so.
   */
  async getPile(
    userId: string,
    filters: MusicListFilters,
  ): Promise<PileSummaryResponseDto> {
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        AND: [
          this.entryWhere(userId, filters),
          { status: { in: [...MUSIC_PILE_STATUSES] } },
        ],
      },
      select: { musicItem: { select: { runtimeMin: true } } },
    });
    return summarizePile(
      "MINUTES",
      entries.map((e) => ({
        amount: e.musicItem.runtimeMin,
        estimated: false,
      })),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters.
   */
  async countStatuses(
    userId: string,
    filters: MusicListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const where = this.entryWhere(userId, { ...filters, statuses: [] });
    const byStatus = await this.prisma.musicEntry.groupBy({
      by: ["status"],
      where,
      _count: true,
    });
    return byStatus.map((row) => ({ status: row.status, count: row._count }));
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdateMusicEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const batchQuery = filterBatchQuery(dto);
    const rows = await this.prisma.musicEntry.findMany({
      where: this.bulkWhere(userId, dto),
      orderBy: batchQuery?.orderBy ?? RECENTLY_UPDATED_FIRST,
      take: batchQuery?.take,
      select: {
        id: true,
        musicItemId: true,
        status: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
        musicItem: {
          select: { releaseDate: true, releaseDatePrecision: true },
        },
      },
    });
    const { batch: entries, next } = splitBatch(rows, dto);
    // An unreleased album in the selection is passed over, not the whole
    // batch failed on it (as games).
    const held =
      dto.status !== undefined && dto.status !== MusicStatus.TO_LISTEN
        ? entries.filter((e) => isAlbumUpcoming(e.musicItem))
        : [];
    const result = await applyBulkUpdate(
      entries
        .filter((e) => !held.includes(e))
        .map((e) => ({ ...e, itemId: e.musicItemId })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateMusicEntryDto),
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "MUSIC", itemId),
      },
    );
    return { ...result, skipped: result.skipped + held.length, next };
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkTarget(target);
    const rows = await this.prisma.musicEntry.findMany({
      where: this.bulkWhere(userId, target),
      ...filterBatchQuery(target),
      select: { id: true },
    });
    const { batch, next } = splitBatch(rows, target);
    const result = await applyToEntries(batch, async (e) => {
      await this.deleteEntry(userId, e.id);
      return true;
    });
    return { ...result, next };
  }

  private bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Prisma.MusicEntryWhereInput {
    return target.filters
      ? { AND: [this.entryWhere(userId, target.filters), afterCursor(target)] }
      : { userId, id: { in: target.ids ?? [] } };
  }

  private entryWhere(
    userId: string,
    filters: MusicListFilters,
  ): Prisma.MusicEntryWhereInput {
    const q = searchTerm(filters);
    const albumTypes = filters.albumTypes?.length
      ? { albumType: { in: filters.albumTypes } }
      : {};
    return {
      userId,
      status:
        filters.statuses && filters.statuses.length > 0
          ? { in: filters.statuses as DbMusicStatus[] }
          : undefined,
      favorite: filters.favorite ? true : undefined,
      ...loanWhere(filters.loan),
      musicItem:
        q || filters.albumTypes?.length
          ? { ...(q ? { title: titleContains(q) } : {}), ...albumTypes }
          : undefined,
    };
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<MusicEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.musicEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.MUSIC,
        entry.musicItemId,
      ),
    );
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdateMusicEntryDto,
  ): Promise<MusicEntryResponseDto> {
    const before = await this.assertEntryOwnership(userId, entryId);

    if (
      (dto.status !== undefined && dto.status !== MusicStatus.TO_LISTEN) ||
      (dto.rating !== null && dto.rating !== undefined) ||
      !!dto.startedAt ||
      !!dto.finishedAt
    ) {
      await assertAlbumReleased(this.prisma, before.musicItemId);
    }

    const entry = await this.prisma.musicEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        notes: dto.notes,
        favorite: dto.favorite,
        startedAt:
          dto.startedAt === undefined
            ? dto.status === MusicStatus.LISTENING && before?.startedAt === null
              ? new Date()
              : undefined
            : toDateOrNull(dto.startedAt),
        finishedAt:
          dto.finishedAt === undefined
            ? dto.status === MusicStatus.LISTENED && before?.finishedAt === null
              ? new Date()
              : undefined
            : toDateOrNull(dto.finishedAt),
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: ownershipSourceUpdate(before.ownershipStatus, dto),
        ...loanUpdate(before, dto),
        releaseReminderAt:
          dto.releaseAlertsEnabled === undefined
            ? undefined
            : dto.releaseAlertsEnabled
              ? (before.releaseReminderAt ?? new Date())
              : null,
      },
      include: ENTRY_INCLUDE,
    });

    await this.publishWrite(userId, entry, before);

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.MUSIC,
        entry.musicItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.MUSIC,
        entry.musicItemId,
      ),
    );
  }

  /**
   * `Review`/`Comment` point at the work, not the entry, so they never
   * cascade on entry removal — same bug class as MEDIA's
   * `deleteEntry` had before commit `0db5dc6` fixed it there. Music has no
   * replay/reread concept, so no third table to clean up here.
   */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    // Loaded before the transaction — it deletes this Review outright (not
    // via ReviewService, which handles its own XP revocation) —
    // WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED would otherwise linger
    // until the next nightly reconciliation.
    const reviews = await this.prisma.review.findMany({
      where: { userId, targetId: entry.musicItemId },
      select: { id: true },
    });
    // Same again for its relistens: they cascade with the entry, and
    // ALBUM_RELISTENED is anchored to each one, not to the entry.
    const relistens = await this.prisma.musicRelisten.findMany({
      where: { musicEntryId: entryId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.MUSIC],
        [entry.musicItemId],
      ),
      this.prisma.musicEntry.delete({ where: { id: entryId } }),
    ]);

    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.MUSIC, entryId, [
        { model: "MusicEntry", ids: [entryId] },
        { model: "MusicRelisten", ids: relistens.map((r) => r.id) },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );
  }

  /** Logs a listen of an album beyond its first one. */
  async addRelisten(
    userId: string,
    entryId: string,
    dto: AddAlbumRelistenDto,
  ): Promise<MusicEntryResponseDto> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    if (entry.status !== MusicStatus.LISTENED) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryRelistenNotListened,
      );
    }

    const relisten = await this.prisma.musicRelisten.create({
      data: {
        musicEntryId: entryId,
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : undefined,
      },
    });
    await this.eventBus.emitAsync(
      AlbumRelistenLoggedEvent.NAME,
      new AlbumRelistenLoggedEvent(userId, relisten.id),
    );

    return this.getEntry(userId, entryId);
  }

  /** Stars a track of an album in the library; starring it again changes nothing. */
  async addFavoriteTrack(
    userId: string,
    entryId: string,
    recordingId: string,
    dto: AddFavoriteTrackDto,
  ): Promise<void> {
    await this.assertEntryOwnership(userId, entryId);
    await this.prisma.musicFavoriteTrack.upsert({
      where: {
        musicEntryId_recordingId: { musicEntryId: entryId, recordingId },
      },
      update: {},
      create: { musicEntryId: entryId, recordingId, title: dto.title },
    });
  }

  async removeFavoriteTrack(
    userId: string,
    entryId: string,
    recordingId: string,
  ): Promise<void> {
    await this.assertEntryOwnership(userId, entryId);
    await this.prisma.musicFavoriteTrack.deleteMany({
      where: { musicEntryId: entryId, recordingId },
    });
  }

  /**
   * Takes back the first listen: the oldest relisten becomes the first one,
   * or, with none, the album goes back to listen.
   */
  async removeFirstListen(
    userId: string,
    entryId: string,
  ): Promise<MusicEntryResponseDto> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    if (entry.status !== MusicStatus.LISTENED) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryRelistenNotListened,
      );
    }

    const oldest = await this.prisma.musicRelisten.findFirst({
      where: { musicEntryId: entryId },
      orderBy: { finishedAt: "asc" },
      select: { id: true, finishedAt: true },
    });

    if (!oldest) {
      return this.updateEntry(userId, entryId, {
        status: MusicStatus.TO_LISTEN,
        finishedAt: null,
      });
    }

    // Revoked first, as deleteRelisten does: a retry then still reaches it.
    await this.eventBus.emitAsync(
      AlbumRelistenRemovedEvent.NAME,
      new AlbumRelistenRemovedEvent(userId, oldest.id),
    );
    await this.prisma.$transaction([
      this.prisma.musicEntry.update({
        where: { id: entryId },
        data: { finishedAt: oldest.finishedAt },
      }),
      this.prisma.musicRelisten.delete({ where: { id: oldest.id } }),
    ]);
    return this.getEntry(userId, entryId);
  }

  async deleteRelisten(userId: string, relistenId: string): Promise<void> {
    await deleteOwnedReplay({
      userId,
      replayId: relistenId,
      revoke: () =>
        this.eventBus.emitAsync(
          AlbumRelistenRemovedEvent.NAME,
          new AlbumRelistenRemovedEvent(userId, relistenId),
        ),
      findOwnerId: async () =>
        (
          await this.prisma.musicRelisten.findUnique({
            where: { id: relistenId },
            select: { musicEntry: { select: { userId: true } } },
          })
        )?.musicEntry.userId ?? null,
      remove: () =>
        this.prisma.musicRelisten.delete({ where: { id: relistenId } }),
    });
  }

  /**
   * Album detail page: catalogue metadata + the user's library state in one
   * call. Served from the cache when the album is already persisted,
   * otherwise fetched live (persisting nothing — a previewed album must not
   * enter the on-demand cache).
   */
  async getMusicDetail(
    userId: string,
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetailResponseDto> {
    const details = await this.musicItemService.getLiveDetails(
      source,
      sourceId,
    );

    const ref = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
    });

    return {
      ...details,
      commentTargetId: ref?.musicItemId ?? null,
      entry: ref ? await this.entryFor(userId, ref.musicItemId) : null,
    };
  }

  /** The viewer's status for each MusicBrainz album they track (an artist's page). */
  async statusesBySourceId(
    userId: string,
    sourceIds: string[],
  ): Promise<Map<string, DbMusicStatus>> {
    if (sourceIds.length === 0) return new Map();
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        userId,
        musicItem: {
          externalIds: {
            some: { source: "MUSICBRAINZ", externalId: { in: sourceIds } },
          },
        },
      },
      select: {
        status: true,
        musicItem: {
          select: {
            externalIds: {
              where: { source: "MUSICBRAINZ" },
              select: { externalId: true },
            },
          },
        },
      },
    });
    return new Map(
      entries.flatMap((entry) =>
        entry.musicItem.externalIds.map(
          (ext) => [ext.externalId, entry.status] as const,
        ),
      ),
    );
  }

  /**
   * The page's first paint for an album the instance already stores, without
   * calling MusicBrainz (see BookLibraryService.getStoredBookDetail). The
   * track list and links stay empty until getMusicDetail answers. Null when
   * nobody tracks the album.
   */
  async getStoredMusicDetail(
    userId: string,
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetailResponseDto | null> {
    const ref = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: {
        musicItem: { include: { credits: { orderBy: { position: "asc" } } } },
      },
    });
    if (!ref) return null;

    const item = ref.musicItem;
    return {
      source,
      sourceId,
      title: item.title,
      artists: item.artists,
      artistRefs: item.credits.map((artist) => ({
        source: CreatorSource.MUSICBRAINZ,
        id: artist.artistId,
        name: artist.name,
      })),
      year: item.releaseDate?.getUTCFullYear() ?? null,
      coverUrl: item.coverUrl,
      genres: item.genres,
      albumType: item.albumType,
      trackCount: item.trackCount,
      releaseDate: item.releaseDate ? utcDateKey(item.releaseDate) : null,
      releaseDatePrecision:
        item.releaseDatePrecision === "DAY" ||
        item.releaseDatePrecision === "MONTH" ||
        item.releaseDatePrecision === "YEAR"
          ? (item.releaseDatePrecision.toLowerCase() as
              "day" | "month" | "year")
          : null,
      upcoming: isAlbumUpcoming(item),
      disambiguation: null,
      externalLinks: [],
      listenLinks: [],
      label: null,
      catalogNumber: null,
      tracks: [],
      totalDurationMs: null,
      commentTargetId: item.id,
      entry: await this.entryFor(userId, item.id),
    };
  }

  private async entryFor(
    userId: string,
    musicItemId: string,
  ): Promise<MusicEntryResponseDto | null> {
    const entryRow = await this.prisma.musicEntry.findUnique({
      where: { userId_musicItemId: { userId, musicItemId } },
      include: ENTRY_INCLUDE,
    });
    if (!entryRow) return null;

    return toEntryDto(
      entryRow,
      await this.reviews.getRating(userId, WorkTargetType.MUSIC, musicItemId),
    );
  }

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.musicEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }
}

function toMusicItemDto(
  album: MusicItem & { externalIds: MusicExternalId[] },
): MusicItemResponseDto {
  return {
    id: album.id,
    title: album.title,
    artists: album.artists,
    coverUrl: album.coverUrl,
    albumType: album.albumType,
    canonicalSource: album.canonicalSource as MusicSource,
    sourceId: canonicalExternalId(album, album.externalIds),
    releaseYear: yearOf(album.releaseDate),
  };
}

function toEntryDto(
  entry: EntryWithAlbum,
  rating: number | null,
): MusicEntryResponseDto {
  return {
    id: entry.id,
    album: toMusicItemDto(entry.musicItem),
    status: entry.status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    relistens: entry.relistens.map((relisten) => ({
      id: relisten.id,
      finishedAt: relisten.finishedAt.toISOString(),
    })),
    favoriteTrackIds: entry.favoriteTracks.map((track) => track.recordingId),
    createdAt: entry.createdAt.toISOString(),
    ownershipStatus: entry.ownershipStatus as MusicOwnershipStatus,
    ownershipSource: entry.ownershipSource,
    ...loanFields(entry),
    loanActive: isLoanActive(entry),
    releaseAlertsEnabled: entry.releaseReminderAt !== null,
  };
}
