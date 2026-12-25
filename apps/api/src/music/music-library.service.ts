import { RealtimeEvent } from "@loomkeep/shared/contracts";
import {
  Domain,
  MusicOwnershipStatus,
  MusicStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { RatingService } from "../reviews/rating.service";

import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { Prisma } from "@prisma/client";
import { toDateOrNull } from "../common/date.util";
import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { EventsGateway } from "../events/events.gateway";
import { ListItemService } from "../lists/list-item.service";
import { PrismaService } from "../prisma/prisma.service";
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
import {
  assertEntryOwnership,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
} from "../work/entry-lifecycle.util";
import {
  LOAN_INCLUDE,
  loanUpdate,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import {
  publishCompletionChange,
  publishStatusChange,
} from "../work/entry-publish.util";
import { EntryAddedEvent, EntryRemovedEvent } from "../work/entry.events";
import { isItemUpcoming } from "../work/release-date.util";
import type { AddFavoriteTrackDto } from "./dto/add-favorite-track.dto";
import type { BulkUpdateMusicEntriesBody } from "./dto/bulk-update-music-entries.dto";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import { UpdateMusicEntryDto } from "./dto/update-music-entry.dto";
import { UpsertMusicEntryDto } from "./dto/upsert-music-entry.dto";
import { musicEntryWhere } from "./music-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./music-entry.mapper";
import { MusicItemService } from "./music-item.service";
import { assertAlbumReleased } from "./music-release.util";

@Injectable()
export class MusicLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly musicItemService: MusicItemService,
    private readonly ratings: RatingService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListItemService,
  ) {}

  /**
   * Tells gamification and social what a write did (docs/adr/0004): the
   * status change always, and the album becoming listened to or no longer so.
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
    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.MUSIC,
        targetType: WorkTargetType.MUSIC,
        targetId: entry.musicItemId,
      },
      before,
      entry,
    );
    await publishCompletionChange(
      this.eventBus,
      { userId, domain: Domain.MUSIC, entryId: entry.id },
      before?.status === MusicStatus.LISTENED,
      entry.status === MusicStatus.LISTENED,
    );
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
      await this.ratings.setRating(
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
      await this.ratings.getRating(userId, WorkTargetType.MUSIC, musicItem.id),
    );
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
        ? entries.filter((e) => isItemUpcoming(e.musicItem))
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
      ? { AND: [musicEntryWhere(userId, target.filters), afterCursor(target)] }
      : { userId, id: { in: target.ids ?? [] } };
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
      await this.ratings.setRating(
        userId,
        WorkTargetType.MUSIC,
        entry.musicItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.ratings.getRating(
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

  assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.musicEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }
}
