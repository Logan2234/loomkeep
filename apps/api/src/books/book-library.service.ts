import { ErrorCode } from "@loomkeep/shared/catalog";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import { BookStatus, Domain, WorkTargetType } from "@loomkeep/shared/enums";
import { canPause } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull } from "../common/date.util";
import { EventsGateway } from "../events/events.gateway";
import { RatingService } from "../reviews/rating.service";
import {
  addToList,
  applyBulkUpdate,
  assertBulkUpdate,
  bulkDeleteEntries,
  bulkTargetWhere,
  filterBatchQuery,
  splitBatch,
} from "../work/bulk-entries.util";
import {
  assertEntryOwnership,
  assertPausable,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  typedFinishOf,
} from "../work/entry-lifecycle.util";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListItemService } from "../lists/list-item.service";
import { PrismaService } from "../prisma/prisma.service";
import { AgeGateService } from "../users/age-gate.service";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import {
  LOAN_INCLUDE,
  loanUpdate,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import { publishStatusChange } from "../work/entry-publish.util";
import { EntryAddedEvent, EntryRemovedEvent } from "../work/entry.events";
import { SessionRemovedEvent } from "../work/session.events";
import { bookEntryWhere } from "./book-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./book-entry.mapper";
import { BookItemService } from "./book-item.service";
import { BookMilestonesService } from "./book-milestones.service";
import { BookReadingService } from "./book-reading.service";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";
import type { BulkUpdateBookEntriesBody } from "./dto/bulk-update-book-entries.dto";
import { UpdateBookEntryDto } from "./dto/update-book-entry.dto";
import { UpsertBookEntryDto } from "./dto/upsert-book-entry.dto";

@Injectable()
export class BookLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookItemService: BookItemService,
    private readonly ageGate: AgeGateService,
    private readonly ratings: RatingService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListItemService,
    private readonly milestones: BookMilestonesService,
    private readonly readings: BookReadingService,
  ) {}

  /** First touch of a book persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    const bookItem = await this.bookItemService.upsertFromSource(
      dto.source,
      dto.sourceId,
    );

    // The detail page checks the catalogue's own flag, and so must
    // tracking the work straight from a search or an import.
    if (bookItem.isAdult) {
      const allowAdult = await this.ageGate.allowsAdultContent(userId);
      this.ageGate.assertAdultAllowed(true, allowAdult);
    }

    const before = await this.prisma.bookEntry.findUnique({
      where: { userId_bookItemId: { userId, bookItemId: bookItem.id } },
      select: { status: true, favorite: true },
    });

    assertPausable(before, dto.status);

    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
      editionKey: dto.editionKey,
      referencePageCount: dto.referencePageCount,
      ...(dto.status === BookStatus.READ && dto.referencePageCount
        ? {
            currentPage: dto.referencePageCount,
            readingBaselinePage: dto.referencePageCount,
          }
        : {}),
    };
    let entry = await retryAfterUniqueRace(() =>
      this.prisma.bookEntry.upsert({
        where: { userId_bookItemId: { userId, bookItemId: bookItem.id } },
        update: changes,
        create: { userId, bookItemId: bookItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

    entry.finishedAt = await this.readings.syncFinishedAt(userId, bookItem.id);
    const statusReading =
      dto.status &&
      before?.status !== dto.status &&
      (before !== null || dto.status !== BookStatus.TO_READ)
        ? await this.readings.syncReadingStatus(entry.id, dto.status)
        : null;

    if (statusReading) {
      entry = await this.prisma.bookEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: ENTRY_INCLUDE,
      });
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.BOOKS,
        targetType: WorkTargetType.BOOK,
        targetId: bookItem.id,
      },
      before,
      entry,
    );

    if (before === null) {
      const count = await this.prisma.bookEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.BOOKS, entry.id, count === 1),
      );
    }

    if (
      statusReading &&
      (await this.readings.publishCycleCompletion(
        userId,
        entry.bookItemId,
        before?.status,
        entry.status,
        statusReading,
      ))
    ) {
      await this.milestones.publishFinish(
        userId,
        entry.bookItemId,
        statusReading.finishedAt,
      );
    }

    if (dto.rating !== undefined) {
      await this.ratings.setRating(
        userId,
        WorkTargetType.BOOK,
        bookItem.id,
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
      await this.ratings.getRating(userId, WorkTargetType.BOOK, bookItem.id),
    );
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdateBookEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const batchQuery = filterBatchQuery(dto);
    const rows = await this.prisma.bookEntry.findMany({
      where: this.bulkWhere(userId, dto),
      orderBy: batchQuery?.orderBy ?? RECENTLY_UPDATED_FIRST,
      take: batchQuery?.take,
      select: {
        id: true,
        bookItemId: true,
        status: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
      },
    });
    const { batch: entries, next } = splitBatch(rows, dto);
    const result = await applyBulkUpdate(
      entries.map((e) => ({ ...e, itemId: e.bookItemId })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateBookEntryDto),
        setStatus: async (entry, status) => {
          if (
            status === BookStatus.PAUSED &&
            !canPause(entry.status as BookStatus)
          )
            return false;
          await this.updateEntry(userId, entry.id, {
            status: status as BookStatus,
          });
          return true;
        },
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "BOOK", itemId),
      },
    );
    return { ...result, next };
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return bulkDeleteEntries(
      target,
      (batch) =>
        this.prisma.bookEntry.findMany({
          where: this.bulkWhere(userId, target),
          ...batch,
          select: { id: true },
        }),
      (entryId) => this.deleteEntry(userId, entryId),
    );
  }

  private bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Prisma.BookEntryWhereInput {
    return bulkTargetWhere(userId, target, bookEntryWhere);
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdateBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    const before = await this.assertEntryOwnership(userId, entryId);
    const pageCount = dto.referencePageCount ?? before.referencePageCount;

    // Only a page that changed: a client echoing back an entry already past
    // its count (nothing capped it before) can still edit the rest.
    if (
      dto.currentPage !== undefined &&
      dto.currentPage !== before.currentPage &&
      pageCount !== null &&
      dto.currentPage > pageCount
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
      );
    }

    assertPausable(before, dto.status);

    const typedFinish = typedFinishOf(dto.finishedAt, before.finishedAt);
    const completedReading =
      dto.status && before?.status !== dto.status
        ? await this.readings.syncReadingStatus(
            entryId,
            dto.status,
            typedFinish,
          )
        : null;
    const correctedPage =
      dto.status === BookStatus.READ
        ? completedReading?.currentPage
        : undefined;

    const entry = await this.prisma.bookEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        notes: dto.notes,
        favorite: dto.favorite,
        currentPage: dto.currentPage ?? correctedPage,
        readingBaselinePage: dto.currentPage ?? correctedPage,
        editionKey: dto.editionKey,
        referencePageCount: dto.referencePageCount,
        startedAt:
          dto.startedAt === undefined ? undefined : toDateOrNull(dto.startedAt),
        finishedAt:
          dto.finishedAt === undefined
            ? dto.status === BookStatus.READ && before?.finishedAt === null
              ? new Date()
              : undefined
            : toDateOrNull(dto.finishedAt),
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: ownershipSourceUpdate(before.ownershipStatus, dto),
        ...loanUpdate(before, dto),
      },
      include: ENTRY_INCLUDE,
    });

    if (
      dto.currentPage !== undefined &&
      (entry.status === BookStatus.READING ||
        entry.status === BookStatus.PAUSED)
    ) {
      entry.currentPage = await this.readings.moveActiveReadingTo(
        entryId,
        dto.currentPage,
      );
    }

    // The finish of a book already read, corrected: its reading follows, or
    // it would keep counting for the year it was marked read in.
    if (typedFinish && !completedReading && entry.status === BookStatus.READ) {
      await this.readings.moveLatestFinish(entryId, typedFinish);
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.BOOKS,
        targetType: WorkTargetType.BOOK,
        targetId: entry.bookItemId,
      },
      before,
      entry,
    );

    if (
      completedReading &&
      (await this.readings.publishCycleCompletion(
        userId,
        entry.bookItemId,
        before?.status,
        entry.status,
        completedReading,
      ))
    ) {
      await this.milestones.publishFinish(
        userId,
        entry.bookItemId,
        completedReading.finishedAt,
      );
    }

    if (dto.rating !== undefined) {
      await this.ratings.setRating(
        userId,
        WorkTargetType.BOOK,
        entry.bookItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.ratings.getRating(
        userId,
        WorkTargetType.BOOK,
        entry.bookItemId,
      ),
    );
  }

  /** Reviews and comments target the work, not the entry: cleaned up here. */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    // Loaded before the transaction because readings cascade with the entry.
    const readings = await this.prisma.bookReading.findMany({
      where: { bookEntryId: entryId },
      select: { id: true },
    });
    const sessions = await this.prisma.bookSession.findMany({
      where: { bookEntryId: entryId },
      select: { id: true, createdAt: true },
    });
    // Same reason: the transaction below deletes this Review outright (not
    // via ReviewService, which handles its own XP revocation) —
    // WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED would otherwise linger
    // until the next nightly reconciliation.
    const reviews = await this.prisma.review.findMany({
      where: { userId, targetId: entry.bookItemId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.BOOK],
        [entry.bookItemId],
      ),
      this.prisma.bookEntry.delete({ where: { id: entryId } }),
    ]);

    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.BOOKS, entryId, [
        { model: "BookReading", ids: readings.map((reading) => reading.id) },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );

    for (const session of sessions) {
      await this.eventBus.emitAsync(
        SessionRemovedEvent.NAME,
        new SessionRemovedEvent(
          userId,
          { model: "BookSession", id: session.id },
          session.createdAt,
        ),
      );
    }
  }

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.bookEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }
}
