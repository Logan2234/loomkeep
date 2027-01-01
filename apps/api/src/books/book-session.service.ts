import {
  BookStatus,
  Domain,
  TrackingCycleStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import {
  SessionSource,
  type BookReading,
  type BookSession,
} from "@prisma/client";
import { addDays, utcDateKey } from "../common/date.util";
import { localDayOrUtc } from "../common/local-day.util";
import { toPagedResult } from "../common/pagination.util";
import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { sessionPeriodMinutes } from "../common/session-period.util";
import {
  normalizeSessionNotes,
  SESSION_PAGE_SIZE,
  sessionDate,
} from "../common/session.util";
import { PrismaService } from "../prisma/prisma.service";
import {
  assertEntryOwnership,
  assertSessionOwnership,
} from "../work/entry-lifecycle.util";
import { CycleCompletionChangedEvent } from "../work/entry.events";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
  SessionUpdatedEvent,
} from "../work/session.events";
import { BookMilestonesService } from "./book-milestones.service";
import { toReadingDto } from "./book-reading.mapper";
import {
  dropEmptyReading,
  recomputeReading,
  reopenIfItFinished,
  resolveReading,
  statusOnceCorrected,
  statusOnceRead,
} from "./book-reading.writer";
import {
  assertEdition,
  normalizePages,
  normalizeUpdatePages,
} from "./book-session-pages.util";
import { toBookSessionDto } from "./book-session.mapper";
import type {
  BookSessionMutationResponseDto,
  BookSessionSummaryResponseDto,
} from "./dto/book-session-response.dto";
import { CreateBookSessionDto } from "./dto/create-book-session.dto";
import { UpdateBookSessionDto } from "./dto/update-book-session.dto";

const PACE_WINDOW_DAYS = 30;

@Injectable()
export class BookSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
    private readonly milestones: BookMilestonesService,
  ) {}

  async list(
    userId: string,
    entryId: string,
    page = 1,
  ): Promise<BookSessionSummaryResponseDto> {
    await this.ownedEntry(userId, entryId);
    return this.summary(entryId, Math.max(1, page));
  }

  async create(
    userId: string,
    entryId: string,
    dto: CreateBookSessionDto,
    source: SessionSource = SessionSource.MANUAL,
  ): Promise<BookSessionMutationResponseDto> {
    const occurredAt = sessionDate(dto.occurredAt);
    const entry = await this.ownedEntry(userId, entryId);
    assertEdition(entry);
    const pages = normalizePages(dto, entry.referencePageCount);

    const { session, reading, completed } = await retryAfterUniqueRace(() =>
      // Two first sessions at once may both create cycle number 1; the
      // retry then finds the one the other created.
      this.prisma.$transaction(async (tx) => {
        const reading = await resolveReading(
          tx,
          entry,
          occurredAt,
          dto.cycleAction,
        );
        const status = await statusOnceRead(tx, entry, occurredAt);
        const created = await tx.bookSession.create({
          data: {
            bookEntryId: entry.id,
            readingId: reading?.id ?? null,
            durationMinutes: dto.durationMinutes,
            notes: normalizeSessionNotes(dto.notes),
            occurredAt,
            source,
            ...pages,
          },
        });
        await tx.bookEntry.update({
          where: { id: entry.id },
          data: {
            trackedReadingMinutes: { increment: dto.durationMinutes },
          },
        });

        if (!reading) {
          return { session: created, reading: null, completed: false };
        }

        await tx.bookReading.update({
          where: { id: reading.id },
          data: {
            trackedMinutes: { increment: dto.durationMinutes },
            pagesRead: { increment: pages.pagesRead },
          },
        });
        const recomputed = await recomputeReading(
          tx,
          reading.id,
          entry.id,
          status,
          occurredAt,
        );
        return {
          session: created,
          reading,
          completed: recomputed.completed,
        };
      }),
    );

    await this.eventBus.emitAsync(
      SessionLoggedEvent.NAME,
      new SessionLoggedEvent(
        userId,
        Domain.BOOKS,
        { model: "BookSession", id: session.id },
        { type: WorkTargetType.BOOK, id: entry.bookItemId },
        this.activityData(session),
      ),
    );
    await this.publishCompletion(userId, reading, completed);

    return {
      session: toBookSessionDto(session, reading?.number ?? null),
      summary: await this.summary(entry.id, 1),
    };
  }

  async update(
    userId: string,
    sessionId: string,
    dto: UpdateBookSessionDto,
  ): Promise<BookSessionMutationResponseDto> {
    const before = await this.ownedSession(userId, sessionId);
    const occurredAt = dto.occurredAt
      ? sessionDate(dto.occurredAt)
      : before.occurredAt;
    const pages = normalizeUpdatePages(
      before,
      dto,
      before.reading?.referencePageCount ?? before.bookEntry.referencePageCount,
    );
    const durationMinutes = dto.durationMinutes ?? before.durationMinutes;
    const durationDelta = durationMinutes - before.durationMinutes;
    const pagesDelta = pages.pagesRead - before.pagesRead;
    const { session, completed, reopened } = await this.prisma.$transaction(
      async (tx) => {
        const updated = await tx.bookSession.update({
          where: { id: sessionId },
          data: {
            durationMinutes,
            notes:
              dto.notes === undefined
                ? before.notes
                : normalizeSessionNotes(dto.notes),
            occurredAt,
            ...pages,
          },
        });

        if (durationDelta !== 0) {
          await tx.bookEntry.update({
            where: { id: before.bookEntryId },
            data: {
              trackedReadingMinutes: { increment: durationDelta },
            },
          });
        }

        if (before.readingId) {
          await tx.bookReading.update({
            where: { id: before.readingId },
            data: {
              ...(durationDelta !== 0
                ? { trackedMinutes: { increment: durationDelta } }
                : {}),
              ...(pagesDelta !== 0
                ? { pagesRead: { increment: pagesDelta } }
                : {}),
            },
          });

          if (before.reading?.status === TrackingCycleStatus.ACTIVE) {
            const recomputed = await recomputeReading(
              tx,
              before.readingId,
              before.bookEntryId,
              statusOnceCorrected(before.bookEntry.status),
              occurredAt,
            );
            return {
              session: updated,
              completed: recomputed.completed,
              reopened: false,
            };
          }

          if (before.reading?.status === TrackingCycleStatus.COMPLETED) {
            const reopened = await reopenIfItFinished(tx, before, (current) =>
              current.map((row) => (row.id === before.id ? before : row)),
            );
            return { session: updated, completed: false, reopened };
          }
        }

        return { session: updated, completed: false, reopened: false };
      },
    );
    if (reopened) await this.publishReopened(userId, before.reading!);

    await this.eventBus.emitAsync(
      SessionUpdatedEvent.NAME,
      new SessionUpdatedEvent(
        { model: "BookSession", id: session.id },
        this.activityData(session),
      ),
    );
    await this.publishCompletion(userId, before.reading, completed);
    return {
      session: toBookSessionDto(session, before.reading?.number ?? null),
      summary: await this.summary(before.bookEntryId, 1),
    };
  }

  async delete(userId: string, sessionId: string): Promise<void> {
    const session = await this.ownedSession(userId, sessionId);
    const reopened = await this.prisma.$transaction(async (tx) => {
      await tx.bookSession.delete({ where: { id: sessionId } });
      await tx.bookEntry.update({
        where: { id: session.bookEntryId },
        data: {
          trackedReadingMinutes: { decrement: session.durationMinutes },
        },
      });
      if (!session.readingId) return false;

      const remaining = await tx.bookSession.count({
        where: { readingId: session.readingId },
      });

      if (
        remaining === 0 &&
        session.reading?.status === TrackingCycleStatus.ACTIVE &&
        session.bookEntry.status !== BookStatus.PAUSED
      ) {
        await dropEmptyReading(tx, session);
        return false;
      }

      await tx.bookReading.update({
        where: { id: session.readingId },
        data: {
          trackedMinutes: { decrement: session.durationMinutes },
          pagesRead: { decrement: session.pagesRead },
        },
      });

      if (session.reading?.status === TrackingCycleStatus.ACTIVE) {
        await recomputeReading(
          tx,
          session.readingId,
          session.bookEntryId,
          statusOnceCorrected(session.bookEntry.status),
        );
        return false;
      }

      if (session.reading?.status !== TrackingCycleStatus.COMPLETED) {
        return false;
      }

      const reopened = await reopenIfItFinished(tx, session, (current) => [
        ...current,
        session,
      ]);
      // Its only session gone, the reopened reading is empty: dropped as an
      // active one would be.
      if (reopened && remaining === 0) await dropEmptyReading(tx, session);
      return reopened;
    });

    if (reopened) await this.publishReopened(userId, session.reading!);

    await this.eventBus.emitAsync(
      SessionRemovedEvent.NAME,
      new SessionRemovedEvent(
        userId,
        { model: "BookSession", id: sessionId },
        session.createdAt,
      ),
    );
  }

  /** Gamification takes back what the finish earned. */
  private async publishReopened(
    userId: string,
    reading: Pick<BookReading, "id" | "number">,
  ): Promise<void> {
    await this.eventBus.emitAsync(
      CycleCompletionChangedEvent.NAME,
      new CycleCompletionChangedEvent(
        userId,
        Domain.BOOKS,
        { id: reading.id, number: reading.number },
        false,
        null,
      ),
    );
  }

  /**
   * A session that finishes the reading publishes it, with the book's
   * catalogued length, and awards what the finish completes (series, reading
   * goal), as marking the book read does.
   */
  private async publishCompletion(
    userId: string,
    reading: Pick<BookReading, "id" | "number"> | null | undefined,
    completed: boolean,
  ): Promise<void> {
    if (!completed || !reading) return;

    const owner = await this.prisma.bookReading.findUnique({
      where: { id: reading.id },
      select: {
        finishedAt: true,
        bookEntry: {
          select: {
            bookItemId: true,
            bookItem: { select: { pageCount: true } },
          },
        },
      },
    });
    await this.eventBus.emitAsync(
      CycleCompletionChangedEvent.NAME,
      new CycleCompletionChangedEvent(
        userId,
        Domain.BOOKS,
        { id: reading.id, number: reading.number },
        true,
        owner?.bookEntry.bookItem.pageCount ?? null,
      ),
    );

    // The series and the reading goal it may complete, as marking it read does.
    if (owner) {
      await this.milestones.publishFinish(
        userId,
        owner.bookEntry.bookItemId,
        owner.finishedAt,
      );
    }
  }

  private async summary(
    entryId: string,
    page: number,
  ): Promise<BookSessionSummaryResponseDto> {
    const now = new Date();
    const paceSince = new Date(now);
    paceSince.setUTCDate(paceSince.getUTCDate() - PACE_WINDOW_DAYS);
    const [rows, recent, totalSessions, entry] = await Promise.all([
      this.prisma.bookSession.findMany({
        where: { bookEntryId: entryId },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * SESSION_PAGE_SIZE,
        take: SESSION_PAGE_SIZE + 1,
        include: { reading: { select: { number: true } } },
      }),
      this.prisma.bookSession.findMany({
        where: { bookEntryId: entryId, occurredAt: { gte: paceSince } },
        select: { occurredAt: true, durationMinutes: true, pagesRead: true },
      }),
      this.prisma.bookSession.count({ where: { bookEntryId: entryId } }),
      this.prisma.bookEntry.findUniqueOrThrow({
        where: { id: entryId },
        select: {
          currentPage: true,
          referencePageCount: true,
          trackedReadingMinutes: true,
          status: true,
          readings: {
            where: { status: TrackingCycleStatus.ACTIVE },
            take: 1,
            select: {
              id: true,
              number: true,
              status: true,
              editionKey: true,
              referencePageCount: true,
              currentPage: true,
              startedAt: true,
              finishedAt: true,
              trackedMinutes: true,
              pagesRead: true,
              _count: { select: { sessions: true } },
            },
          },
          user: { select: { timezone: true } },
        },
      }),
    ]);
    const timezone = entry.user.timezone ?? "UTC";
    const periods = sessionPeriodMinutes(recent, timezone, now);
    const days = new Set(
      recent.map((session) => localDayOrUtc(timezone, session.occurredAt)),
    );
    const recentPages = recent.reduce(
      (total, session) => total + session.pagesRead,
      0,
    );
    const averagePagesPerDay =
      days.size >= 3 ? Math.round((recentPages / days.size) * 10) / 10 : null;
    const remaining =
      entry.referencePageCount === null
        ? null
        : Math.max(0, entry.referencePageCount - entry.currentPage);
    const estimatedCompletionDate =
      averagePagesPerDay && remaining && remaining > 0
        ? utcDateKey(addDays(now, Math.ceil(remaining / averagePagesPerDay)))
        : null;

    const { items, hasMore } = toPagedResult(rows, SESSION_PAGE_SIZE);
    return {
      items: items.map((session) =>
        toBookSessionDto(session, session.reading?.number ?? null),
      ),
      hasMore,
      totalSessions,
      totalTrackedMinutes: entry.trackedReadingMinutes,
      activeReading: entry.readings[0] ? toReadingDto(entry.readings[0]) : null,
      ...periods,
      averagePagesPerDay,
      estimatedCompletionDate,
      completionSuggested:
        entry.referencePageCount !== null &&
        entry.currentPage >= entry.referencePageCount &&
        entry.status !== "READ",
    };
  }

  private ownedEntry(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.bookEntry.findUnique({
        where: { id: entryId },
        select: {
          id: true,
          userId: true,
          bookItemId: true,
          status: true,
          startedAt: true,
          editionKey: true,
          referencePageCount: true,
          readingBaselinePage: true,
          currentPage: true,
          finishedAt: true,
        },
      }),
    );
  }

  private ownedSession(userId: string, sessionId: string) {
    return assertSessionOwnership(
      userId,
      () =>
        this.prisma.bookSession.findUnique({
          where: { id: sessionId },
          include: {
            bookEntry: {
              select: { userId: true, status: true, referencePageCount: true },
            },
            reading: {
              select: {
                id: true,
                number: true,
                status: true,
                editionKey: true,
                referencePageCount: true,
                baselinePage: true,
                currentPage: true,
              },
            },
          },
        }),
      (session) => session.bookEntry.userId,
    );
  }

  private activityData(
    session: Pick<
      BookSession,
      "durationMinutes" | "pagesRead" | "startPage" | "endPage" | "occurredAt"
    >,
  ) {
    return {
      durationMinutes: session.durationMinutes,
      pagesRead: session.pagesRead,
      startPage: session.startPage,
      endPage: session.endPage,
      occurredAt: session.occurredAt.toISOString(),
    };
  }
}
