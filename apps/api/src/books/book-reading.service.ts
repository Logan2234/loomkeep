import {
  BookStatus,
  Domain,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { BookStatus as DbBookStatus } from "@prisma/client";
import { bookSessionAggregate } from "../common/session-aggregate.util";
import { PrismaService } from "../prisma/prisma.service";
import { publishCycleCompletionChange } from "../work/entry-publish.util";

/**
 * The readings behind a book's entry: what the entry's status, page and finish
 * date say is written to them, and their end is announced for XP.
 */
@Injectable()
export class BookReadingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
  ) {}

  /**
   * Publishes a reading reaching READ, or leaving it; a book's length is the
   * catalogued one, never the edition's page count the reader types.
   */
  publishCycleCompletion(
    userId: string,
    bookItemId: string,
    previousStatus: string | null | undefined,
    nextStatus: string,
    reading: { id: string; number: number },
  ): Promise<boolean> {
    return publishCycleCompletionChange(
      this.eventBus,
      { userId, domain: Domain.BOOKS, cycle: reading },
      previousStatus === BookStatus.READ,
      nextStatus === BookStatus.READ,
      async () => {
        const item = await this.prisma.bookItem.findUnique({
          where: { id: bookItemId },
          select: { pageCount: true },
        });
        return item?.pageCount ?? null;
      },
    );
  }

  /**
   * A page typed by hand moves the active reading's baseline so that, with
   * its sessions so far, it lands on that page: the next session then counts
   * from there instead of from the old baseline. Resolves the page reached
   * (the typed one, unless page ranges of earlier sessions go further).
   */
  async moveActiveReadingTo(entryId: string, page: number): Promise<number> {
    const active = await this.prisma.bookReading.findFirst({
      where: { bookEntryId: entryId, status: TrackingCycleStatus.ACTIVE },
      select: {
        id: true,
        baselinePage: true,
        referencePageCount: true,
        sessions: {
          orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
          select: {
            durationMinutes: true,
            pagesRead: true,
            startPage: true,
            endPage: true,
            occurredAt: true,
          },
        },
      },
    });
    if (!active) return page;

    const reached = (baselinePage: number) =>
      bookSessionAggregate(
        baselinePage,
        active.referencePageCount,
        active.sessions,
      ).currentPage;
    const baselinePage = Math.max(
      0,
      active.baselinePage + page - reached(active.baselinePage),
    );
    const currentPage = reached(baselinePage);

    await this.prisma.bookReading.update({
      where: { id: active.id },
      data: { baselinePage, currentPage },
    });
    await this.prisma.bookEntry.update({
      where: { id: entryId },
      data: { currentPage, readingBaselinePage: baselinePage },
    });
    return currentPage;
  }

  async moveLatestFinish(entryId: string, finishedAt: Date) {
    const latest = await this.prisma.bookReading.findFirst({
      where: { bookEntryId: entryId, status: TrackingCycleStatus.COMPLETED },
      orderBy: { number: "desc" },
      select: { id: true },
    });

    if (latest) {
      await this.prisma.bookReading.update({
        where: { id: latest.id },
        data: { finishedAt },
      });
    }
  }

  /**
   * `finishedAt` is the finish the reader typed, for a book logged after the
   * fact: it decides which year's reading goal the book counts for.
   */
  async syncReadingStatus(
    entryId: string,
    status: DbBookStatus,
    finishedAt?: Date,
  ) {
    const [entry, active] = await Promise.all([
      this.prisma.bookEntry.findUniqueOrThrow({
        where: { id: entryId },
        select: {
          editionKey: true,
          referencePageCount: true,
          readingBaselinePage: true,
          currentPage: true,
        },
      }),
      this.prisma.bookReading.findFirst({
        where: { bookEntryId: entryId, status: TrackingCycleStatus.ACTIVE },
        include: { _count: { select: { sessions: true } } },
      }),
    ]);
    const latest =
      active ??
      (await this.prisma.bookReading.findFirst({
        where: { bookEntryId: entryId },
        orderBy: { number: "desc" },
        include: { _count: { select: { sessions: true } } },
      }));

    if (status === BookStatus.TO_READ) {
      if (active && active._count.sessions === 0) {
        await this.prisma.bookReading.delete({ where: { id: active.id } });
      }

      return null;
    }

    if (status === BookStatus.READING || status === BookStatus.PAUSED) {
      if (active) return active;

      if (latest) {
        return this.prisma.bookReading.update({
          where: { id: latest.id },
          data: { status: TrackingCycleStatus.ACTIVE, finishedAt: null },
        });
      }

      return this.prisma.bookReading.create({
        data: {
          bookEntryId: entryId,
          number: 1,
          status: TrackingCycleStatus.ACTIVE,
          editionKey: entry.editionKey,
          referencePageCount: entry.referencePageCount,
          baselinePage: entry.readingBaselinePage,
          currentPage: entry.currentPage,
          startedAt: new Date(),
        },
      });
    }

    const target =
      active ??
      latest ??
      (await this.prisma.bookReading.create({
        data: {
          bookEntryId: entryId,
          number: 1,
          status: TrackingCycleStatus.ACTIVE,
          editionKey: entry.editionKey,
          referencePageCount: entry.referencePageCount,
          baselinePage: entry.readingBaselinePage,
          currentPage: entry.currentPage,
          startedAt: new Date(),
        },
      }));
    return this.prisma.bookReading.update({
      where: { id: target.id },
      data: {
        status:
          status === BookStatus.READ
            ? TrackingCycleStatus.COMPLETED
            : TrackingCycleStatus.DROPPED,
        ...(status === BookStatus.READ && target.referencePageCount !== null
          ? { currentPage: target.referencePageCount }
          : {}),
        finishedAt: finishedAt ?? new Date(),
      },
    });
  }

  /**
   * Keeps `finishedAt` in sync with "has the reader finished this book" —
   * nothing in the UI sets it directly. Mirrors MediaLibraryService.syncFinishedAt
   * for MEDIA; books have no progress model beyond the raw status, so a
   * finished book is simply one marked READ.
   */
  async syncFinishedAt(
    userId: string,
    bookItemId: string,
  ): Promise<Date | null> {
    const entry = await this.prisma.bookEntry.findUnique({
      where: { userId_bookItemId: { userId, bookItemId } },
      select: { status: true, finishedAt: true },
    });
    if (!entry) return null;

    if (entry.status !== "READ" || entry.finishedAt) return entry.finishedAt;

    const finishedAt = new Date();
    await this.prisma.bookEntry.update({
      where: { userId_bookItemId: { userId, bookItemId } },
      data: { finishedAt },
    });
    return finishedAt;
  }
}
