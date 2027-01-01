import {
  BookStatus,
  SessionCycleAction,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { resumesPaused } from "@loomkeep/shared/rules";
import {
  type BookEntry,
  type BookReading,
  type BookSession,
  type Prisma,
} from "@prisma/client";
import { bookSessionAggregate } from "../common/session-aggregate.util";
import { BOOK_STATUS_BY_CYCLE } from "../common/tracking-cycle-status.util";

/** What the reading's aggregate reads of a session. */
interface ReadingSessionRow {
  id: string;
  durationMinutes: number;
  pagesRead: number;
  startPage: number | null;
  endPage: number | null;
  occurredAt: Date;
}

/** What a session makes of the book: one being read again if it was paused. */
export async function statusOnceRead(
  tx: Prisma.TransactionClient,
  entry: { id: string; status: BookStatus },
  occurredAt: Date,
): Promise<BookStatus> {
  if (entry.status !== BookStatus.PAUSED) return BookStatus.READING;

  const last = await tx.bookSession.findFirst({
    where: { bookEntryId: entry.id },
    orderBy: { occurredAt: "desc" },
    select: { occurredAt: true },
  });
  return resumesPaused(occurredAt, last?.occurredAt ?? null)
    ? BookStatus.READING
    : BookStatus.PAUSED;
}

/** A paused book stays so when one of its sessions is corrected or removed. */
export const statusOnceCorrected = (status: BookStatus): BookStatus =>
  status === BookStatus.PAUSED ? BookStatus.PAUSED : BookStatus.READING;

/** The entry goes back to its previous reading, or to "to read" without one. */
export async function dropEmptyReading(
  tx: Prisma.TransactionClient,
  session: Pick<BookSession, "readingId" | "bookEntryId">,
): Promise<void> {
  await tx.bookReading.delete({ where: { id: session.readingId! } });
  const previous = await tx.bookReading.findFirst({
    where: { bookEntryId: session.bookEntryId },
    orderBy: { number: "desc" },
  });
  await tx.bookEntry.update({
    where: { id: session.bookEntryId },
    data: previous
      ? {
          status: BOOK_STATUS_BY_CYCLE[previous.status],
          currentPage: previous.currentPage,
          editionKey: previous.editionKey,
          referencePageCount: previous.referencePageCount,
          readingBaselinePage: previous.baselinePage,
        }
      : {
          status: BookStatus.TO_READ,
          currentPage: 0,
          readingBaselinePage: 0,
          startedAt: null,
        },
  });
}

/**
 * A session deleted or edited down that had carried the reading past its
 * last page (the same session sent twice, most often) takes the finish with
 * it: the reading is active again. `previousOf` turns the sessions as they
 * are now into what they were before the change. A reading finished by
 * hand, which its sessions never took to the end, stays finished, as does
 * an older reading than the latest.
 */
export async function reopenIfItFinished(
  tx: Prisma.TransactionClient,
  changed: Pick<BookSession, "readingId" | "bookEntryId">,
  previousOf: (current: ReadingSessionRow[]) => ReadingSessionRow[],
): Promise<boolean> {
  const readingId = changed.readingId!;
  const [reading, latest, entry, remaining] = await Promise.all([
    tx.bookReading.findUniqueOrThrow({
      where: { id: readingId },
      select: {
        number: true,
        baselinePage: true,
        referencePageCount: true,
        finishedAt: true,
      },
    }),
    tx.bookReading.aggregate({
      where: { bookEntryId: changed.bookEntryId },
      _max: { number: true },
    }),
    tx.bookEntry.findUniqueOrThrow({
      where: { id: changed.bookEntryId },
      select: { status: true, finishedAt: true },
    }),
    tx.bookSession.findMany({
      where: { readingId },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        durationMinutes: true,
        pagesRead: true,
        startPage: true,
        endPage: true,
        occurredAt: true,
      },
    }),
  ]);

  if (
    reading.number !== latest._max.number ||
    entry.status !== BookStatus.READ
  ) {
    return false;
  }

  const aggregate = (sessions: ReadingSessionRow[]) =>
    bookSessionAggregate(
      reading.baselinePage,
      reading.referencePageCount,
      [...sessions].sort(
        (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
      ),
    );
  const without = aggregate(remaining);

  if (
    without.completionSuggested ||
    !aggregate(previousOf(remaining)).completionSuggested
  ) {
    return false;
  }

  await tx.bookReading.update({
    where: { id: readingId },
    data: {
      status: TrackingCycleStatus.ACTIVE,
      finishedAt: null,
      currentPage: without.currentPage,
    },
  });
  await tx.bookEntry.update({
    where: { id: changed.bookEntryId },
    data: {
      status: BookStatus.READING,
      currentPage: without.currentPage,
      // Only the date this reading set: a reread keeps the first finish.
      ...(entry.finishedAt?.getTime() === reading.finishedAt?.getTime()
        ? { finishedAt: null }
        : {}),
    },
  });
  return true;
}

/**
 * `completionAt` is the session that may end the reading. `status` is where
 * the book stands unless it does.
 */
export async function recomputeReading(
  tx: Prisma.TransactionClient,
  readingId: string,
  entryId: string,
  status: BookStatus,
  completionAt?: Date,
): Promise<{ completed: boolean }> {
  const [reading, entry, sessions] = await Promise.all([
    tx.bookReading.findUniqueOrThrow({
      where: { id: readingId },
      select: {
        baselinePage: true,
        referencePageCount: true,
        status: true,
        startedAt: true,
        finishedAt: true,
      },
    }),
    tx.bookEntry.findUniqueOrThrow({
      where: { id: entryId },
      select: { startedAt: true, finishedAt: true },
    }),
    tx.bookSession.findMany({
      where: { readingId },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
      select: {
        durationMinutes: true,
        pagesRead: true,
        startPage: true,
        endPage: true,
        occurredAt: true,
      },
    }),
  ]);
  const aggregate = bookSessionAggregate(
    reading.baselinePage,
    reading.referencePageCount,
    sessions,
  );
  const completed =
    completionAt !== undefined &&
    reading.status === TrackingCycleStatus.ACTIVE &&
    aggregate.completionSuggested;

  await tx.bookReading.update({
    where: { id: readingId },
    data: {
      currentPage: aggregate.currentPage,
      ...(completed
        ? {
            status: TrackingCycleStatus.COMPLETED,
            finishedAt: completionAt,
          }
        : {}),
    },
  });

  await tx.bookEntry.update({
    where: { id: entryId },
    data: {
      currentPage: aggregate.currentPage,
      readingBaselinePage: reading.baselinePage,
      referencePageCount: reading.referencePageCount,
      status: completed ? BookStatus.READ : status,
      ...(entry.startedAt === null && sessions[0]
        ? { startedAt: sessions[0].occurredAt }
        : {}),
      ...(completed && entry.finishedAt === null
        ? { finishedAt: completionAt }
        : {}),
    },
  });

  return { completed };
}

export async function resolveReading(
  tx: Prisma.TransactionClient,
  entry: Pick<
    BookEntry,
    | "id"
    | "status"
    | "editionKey"
    | "referencePageCount"
    | "readingBaselinePage"
    | "currentPage"
  >,
  occurredAt: Date,
  action?: (typeof SessionCycleAction)[keyof typeof SessionCycleAction],
): Promise<BookReading | null> {
  if (action === SessionCycleAction.HISTORY_ONLY) return null;

  const active = await tx.bookReading.findFirst({
    where: { bookEntryId: entry.id, status: TrackingCycleStatus.ACTIVE },
    orderBy: { number: "desc" },
  });
  if (active) return active;

  if (
    entry.status === BookStatus.DROPPED &&
    action === SessionCycleAction.CONTINUE
  ) {
    const dropped = await tx.bookReading.findFirst({
      where: {
        bookEntryId: entry.id,
        status: TrackingCycleStatus.DROPPED,
      },
      orderBy: { number: "desc" },
    });

    if (dropped) {
      return tx.bookReading.update({
        where: { id: dropped.id },
        data: { status: TrackingCycleStatus.ACTIVE, finishedAt: null },
      });
    }
  }

  const mayStart =
    entry.status === BookStatus.TO_READ ||
    entry.status === BookStatus.READING ||
    entry.status === BookStatus.PAUSED ||
    action === SessionCycleAction.RESTART;
  if (!mayStart) return null;

  const last = await tx.bookReading.aggregate({
    where: { bookEntryId: entry.id },
    _max: { number: true },
  });
  const restarting = action === SessionCycleAction.RESTART;
  return tx.bookReading.create({
    data: {
      bookEntryId: entry.id,
      number: (last._max.number ?? 0) + 1,
      status: TrackingCycleStatus.ACTIVE,
      editionKey: entry.editionKey,
      referencePageCount: entry.referencePageCount,
      baselinePage: restarting ? 0 : entry.readingBaselinePage,
      currentPage: restarting ? 0 : entry.currentPage,
      startedAt: occurredAt,
    },
  });
}
