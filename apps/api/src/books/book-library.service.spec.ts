import { Prisma } from "@prisma/client";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { entryEventBus } from "../test-utils/entry-event-bus";
import {
  stubAchievements,
  stubEvents,
  stubSagas,
  stubSessionXp,
  stubXp,
} from "../test-utils/stubs";
import type { AgeGateService } from "../users/age-gate.service";
import type { BookItemService } from "./book-item.service";
import { BookLibraryService } from "./book-library.service";
import { BookMilestonesService } from "./book-milestones.service";
import { BookReadingService } from "./book-reading.service";
import { ReadingGoalService } from "./reading-goal.service";

function makeRow(overrides: Partial<Record<string, unknown>> = {}) {
  const id = (overrides.id as string) ?? "entry-1";
  return {
    id,
    userId: "user-1",
    bookItemId: `book-${id}`,
    status: overrides.status ?? "TO_READ",
    rating: overrides.rating ?? null,
    notes: null,
    favorite: overrides.favorite ?? false,
    currentPage: overrides.currentPage ?? 0,
    startedAt: null,
    finishedAt: overrides.finishedAt ?? null,
    ownershipStatus: "NONE",
    loans: [],
    ownershipSource: null,
    createdAt: overrides.createdAt ?? new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    readings: [],
    sessions: [],
    bookItem: {
      id: `book-${id}`,
      title: overrides.title ?? "Dune",
      authors: overrides.authors ?? ["Frank Herbert"],
      coverUrl: null,
      pageCount: overrides.pageCount ?? null,
      canonicalSource: "OPEN_LIBRARY",
      externalIds: [{ source: "OPEN_LIBRARY", externalId: `ol-${id}` }],
    },
  };
}

describe("BookLibraryService.deleteEntry", () => {
  it("wipes the user's reviews and comments for the book, not just the entry row", async () => {
    const reviewDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const commentUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const bookEntryDelete = vi.fn().mockResolvedValue({});
    const sessionCreatedAt = new Date("2026-01-02T12:00:00.000Z");
    const deleteLinked = vi.fn();
    const refreshAfterDelete = vi.fn();

    const prisma = {
      bookEntry: {
        findUnique: vi.fn().mockResolvedValue({
          id: "entry-1",
          userId: "user-1",
          bookItemId: "book-1",
        }),
        delete: bookEntryDelete,
      },
      review: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: reviewDeleteMany,
      },
      comment: { updateMany: commentUpdateMany },
      bookReading: { findMany: vi.fn().mockResolvedValue([]) },
      bookSession: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: "session-1", createdAt: sessionCreatedAt },
          ]),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;
    const xp = stubXp();

    const service = new BookLibraryService(
      prisma,
      {} as BookItemService,
      {} as AgeGateService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({
        xp,
        activity: {
          emit: vi.fn(),
          deleteLinked,
        } as unknown as import("../social/activity.service").ActivityService,
        sessionXp: { refreshAfterDelete } as never,
      }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: xp as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({
          xp,
          activity: {
            emit: vi.fn(),
            deleteLinked,
          } as unknown as import("../social/activity.service").ActivityService,
          sessionXp: { refreshAfterDelete } as never,
        }),
      ),
    );

    await service.deleteEntry("user-1", "entry-1");

    expect(reviewDeleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        targetType: { in: ["BOOK"] },
        targetId: { in: ["book-1"] },
      },
    });
    expect(commentUpdateMany).toHaveBeenCalledWith({
      where: {
        authorId: "user-1",
        targetType: { in: ["BOOK"] },
        targetId: { in: ["book-1"] },
        deletedAt: null,
      },
      data: { text: null, deletedAt: expect.any(Date) },
    });
    expect(bookEntryDelete).toHaveBeenCalledWith({ where: { id: "entry-1" } });
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "Entry", [
      "entry-1",
    ]);
    expect(deleteLinked).toHaveBeenCalledWith("BookSession", "session-1");
    expect(refreshAfterDelete).toHaveBeenCalledWith("user-1", sessionCreatedAt);
  });
});

describe("BookLibraryService.getPile", () => {
  it("turns the paused pseudo-status into a dated-session filter", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new BookLibraryService(
      { bookEntry: { findMany } } as unknown as PrismaService,
      {} as BookItemService,
      {} as AgeGateService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({ sessionXp: stubSessionXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        { bookEntry: { findMany } } as unknown as PrismaService as never,
        entryEventBus({
          xp: stubXp() as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        { bookEntry: { findMany } } as unknown as PrismaService,
        entryEventBus({ sessionXp: stubSessionXp() }),
      ),
    );

    await service.getPile("user-1", { statuses: ["PAUSED"] });

    const [[query]] = findMany.mock.calls;
    expect(query.where.AND[0].AND[0].OR).toEqual([
      {
        status: "READING",
        sessions: {
          some: { occurredAt: { lt: expect.any(Date) } },
          none: { occurredAt: { gte: expect.any(Date) } },
        },
      },
    ]);
  });
});

describe("BookLibraryService free-to-read filter", () => {
  it("keeps only books with a free online scan, and leaves the rest unfiltered", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new BookLibraryService(
      { bookEntry: { findMany } } as unknown as PrismaService,
      {} as BookItemService,
      {} as AgeGateService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({ sessionXp: stubSessionXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        { bookEntry: { findMany } } as unknown as PrismaService as never,
        entryEventBus({
          xp: stubXp() as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        { bookEntry: { findMany } } as unknown as PrismaService,
        entryEventBus({ sessionXp: stubSessionXp() }),
      ),
    );

    await service.getPile("user-1", { freeToRead: true });
    await service.getPile("user-1", {});

    const [[filtered], [unfiltered]] = findMany.mock.calls;
    expect(filtered.where.AND[0].bookItem).toEqual({
      title: undefined,
      readOnlineUrl: { not: null },
    });
    expect(unfiltered.where.AND[0].bookItem).toBeUndefined();
  });
});

// Reading goals depend on finishedAt, while the UI only sends status.
describe("BookLibraryService — finishedAt sync", () => {
  it("sets finishedAt when a book's status is patched to READ", async () => {
    const entryRow = makeRow({ id: "e1", status: "TO_READ" });

    const findUnique = vi
      .fn()
      // assertEntryOwnership
      .mockResolvedValueOnce({
        id: "e1",
        userId: "user-1",
        status: "TO_READ",
        favorite: false,
        finishedAt: null,
      })
      // syncFinishedAt's lookup, post-write
      .mockResolvedValueOnce({ status: "READ", finishedAt: null });
    const update = vi.fn().mockResolvedValueOnce({
      ...entryRow,
      status: "READ",
      finishedAt: new Date("2026-01-02T00:00:00.000Z"),
    });

    const prisma = {
      bookEntry: {
        findUnique,
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          editionKey: null,
          referencePageCount: null,
          readingBaselinePage: 0,
          currentPage: 0,
        }),
        update,
      },
      bookReading: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "reading-1", number: 1 }),
        update: vi.fn().mockResolvedValue({ id: "reading-1", number: 1 }),
      },
      // No goal set, no series: what a finish can also complete.
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: null }) },
      readingGoal: { findUnique: vi.fn().mockResolvedValue(null) },
      bookItem: { findUnique: vi.fn().mockResolvedValue({ seriesKey: null }) },
    } as unknown as PrismaService;
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as import("../reviews/review.service").ReviewService;
    const activity = {
      emit: vi.fn(),
    } as unknown as import("../social/activity.service").ActivityService;
    const service = new BookLibraryService(
      prisma,
      {} as BookItemService,
      {} as AgeGateService,
      reviews,
      entryEventBus({ activity, sessionXp: stubSessionXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: stubXp() as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({ activity, sessionXp: stubSessionXp() }),
      ),
    );

    const result = await service.updateEntry("user-1", "e1", {
      status: "READ",
    });

    expect(result.finishedAt).not.toBeNull();
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ finishedAt: expect.any(Date) }),
      }),
    );
  });

  it("does not override finishedAt when the caller sets it explicitly", async () => {
    const entryRow = makeRow({ id: "e1", status: "TO_READ" });
    const explicit = "2026-01-15T00:00:00.000Z";

    const findUnique = vi.fn().mockResolvedValueOnce({
      id: "e1",
      userId: "user-1",
      status: "TO_READ",
      favorite: false,
    });
    const update = vi.fn().mockResolvedValueOnce({
      ...entryRow,
      status: "READ",
      finishedAt: new Date(explicit),
    });

    const prisma = {
      bookEntry: {
        findUnique,
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          editionKey: null,
          referencePageCount: null,
          readingBaselinePage: 0,
          currentPage: 0,
        }),
        update,
      },
      bookReading: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "reading-1", number: 1 }),
        update: vi.fn().mockResolvedValue({ id: "reading-1", number: 1 }),
      },
      // No goal set, no series: what a finish can also complete.
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: null }) },
      readingGoal: { findUnique: vi.fn().mockResolvedValue(null) },
      bookItem: { findUnique: vi.fn().mockResolvedValue({ seriesKey: null }) },
    } as unknown as PrismaService;
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as import("../reviews/review.service").ReviewService;
    const activity = {
      emit: vi.fn(),
    } as unknown as import("../social/activity.service").ActivityService;
    const service = new BookLibraryService(
      prisma,
      {} as BookItemService,
      {} as AgeGateService,
      reviews,
      entryEventBus({ activity, sessionXp: stubSessionXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: stubXp() as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({ activity, sessionXp: stubSessionXp() }),
      ),
    );

    const result = await service.updateEntry("user-1", "e1", {
      status: "READ",
      finishedAt: explicit,
    });

    expect(result.finishedAt).toBe(explicit);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe("ReadingGoalService", () => {
  function makeGoalPrisma(overrides: {
    goal?: { target: number } | null;
    completedCount?: number;
  }) {
    const readingGoalFindUnique = vi
      .fn()
      .mockResolvedValue(overrides.goal ?? null);
    const readingGoalUpsert = vi.fn().mockResolvedValue({});
    const bookReadingCount = vi
      .fn()
      .mockResolvedValue(overrides.completedCount ?? 0);

    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: null }) },
      readingGoal: {
        findUnique: readingGoalFindUnique,
        upsert: readingGoalUpsert,
      },
      bookReading: { count: bookReadingCount },
    } as unknown as PrismaService;

    return {
      prisma,
      readingGoalFindUnique,
      readingGoalUpsert,
      bookReadingCount,
    };
  }

  function makeGoalService(prisma: PrismaService) {
    return new ReadingGoalService(
      prisma,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: stubXp() as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
    );
  }

  it("reports target 0 with no goal set, but still counts progress", async () => {
    const { prisma, bookReadingCount } = makeGoalPrisma({
      goal: null,
      completedCount: 3,
    });
    const service = makeGoalService(prisma);

    const result = await service.getReadingGoal("user-1", 2026);

    expect(result).toEqual({ year: 2026, target: 0, completed: 3 });
    expect(bookReadingCount).toHaveBeenCalledWith({
      where: {
        finishedAt: {
          gte: new Date(Date.UTC(2026, 0, 1)),
          lt: new Date(Date.UTC(2027, 0, 1)),
        },
        status: "COMPLETED",
        bookEntry: { userId: "user-1" },
      },
    });
  });

  it("counts every completed reading cycle", async () => {
    const { prisma } = makeGoalPrisma({
      goal: { target: 30 },
      completedCount: 12,
    });
    const service = makeGoalService(prisma);

    const result = await service.getReadingGoal("user-1", 2026);

    expect(result).toEqual({ year: 2026, target: 30, completed: 12 });
  });

  it("scopes the replay count to the current user's entries only", async () => {
    const { prisma, bookReadingCount } = makeGoalPrisma({ goal: null });
    const service = makeGoalService(prisma);

    await service.getReadingGoal("user-1", 2026);

    expect(bookReadingCount).toHaveBeenCalledWith({
      where: {
        finishedAt: {
          gte: new Date(Date.UTC(2026, 0, 1)),
          lt: new Date(Date.UTC(2027, 0, 1)),
        },
        status: "COMPLETED",
        bookEntry: { userId: "user-1" },
      },
    });
  });

  it("upserts the target and returns fresh progress", async () => {
    const { prisma, readingGoalUpsert } = makeGoalPrisma({
      completedCount: 6,
    });
    const service = makeGoalService(prisma);

    const result = await service.upsertReadingGoal("user-1", {
      year: 2026,
      target: 25,
    });

    expect(readingGoalUpsert).toHaveBeenCalledWith({
      where: { userId_year: { userId: "user-1", year: 2026 } },
      update: { target: 25 },
      create: { userId: "user-1", year: 2026, target: 25 },
    });
    expect(result).toEqual({ year: 2026, target: 25, completed: 6 });
  });
});

describe("BookLibraryService — XP wiring", () => {
  const reviews = {
    getRating: vi.fn().mockResolvedValue(null),
    setRating: vi.fn(),
  } as unknown as import("../reviews/review.service").ReviewService;
  const activity = {
    emit: vi.fn(),
  } as unknown as import("../social/activity.service").ActivityService;

  it("adopts the row a concurrent add created instead of failing on the unique key", async () => {
    const findUnique = vi
      .fn()
      // upsertEntry's own "before" lookup: null -> a true creation
      .mockResolvedValueOnce(null)
      // syncFinishedAt's post-write lookup
      .mockResolvedValueOnce({ status: "TO_READ", finishedAt: null });
    const upsert = vi
      .fn()
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
        }),
      )
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "TO_READ" });
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      bookEntry: { findUnique, upsert, count },
    } as unknown as PrismaService;
    const xp = stubXp();
    const events = stubEvents();

    const service = new BookLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "book-1" }),
      } as unknown as BookItemService,
      {} as AgeGateService,
      reviews,
      entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      events,
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: xp as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      ),
    );

    await service.upsertEntry("user-1", {
      source: "OPEN_LIBRARY",
      sourceId: "ol-1",
      status: "TO_READ",
    } as never);

    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it("awards WORK_ADDED and DOMAIN_STARTED only on true first creation, not on update", async () => {
    const findUnique = vi
      .fn()
      // upsertEntry's own "before" lookup: null -> a true creation
      .mockResolvedValueOnce(null)
      // syncFinishedAt's post-write lookup
      .mockResolvedValueOnce({ status: "TO_READ", finishedAt: null });
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "TO_READ" });
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      bookEntry: { findUnique, upsert, count },
    } as unknown as PrismaService;
    const xp = stubXp();
    const events = stubEvents();

    const service = new BookLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "book-1" }),
      } as unknown as BookItemService,
      {} as AgeGateService,
      reviews,
      entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      events,
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: xp as never,
          achievements: stubAchievements() as never,
        }),
        stubSagas() as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      ),
    );

    await service.upsertEntry("user-1", {
      source: "OPEN_LIBRARY",
      sourceId: "ol-1",
      status: "TO_READ",
    } as never);

    expect(xp.award).toHaveBeenCalledWith("user-1", "WORK_ADDED", "e1");
    expect(xp.award).toHaveBeenCalledWith("user-1", "DOMAIN_STARTED", "BOOKS");
    expect(events.emitToUser).toHaveBeenCalledWith(
      "user-1",
      "onboarding-updated",
    );

    // A subsequent update (before !== null) must not re-award either.
    xp.award = vi.fn();
    findUnique
      .mockResolvedValueOnce({ status: "TO_READ", favorite: false })
      .mockResolvedValueOnce({ status: "TO_READ", finishedAt: null });

    await service.upsertEntry("user-1", {
      source: "OPEN_LIBRARY",
      sourceId: "ol-1",
      status: "TO_READ",
    } as never);

    expect(xp.award).not.toHaveBeenCalledWith(
      "user-1",
      "WORK_ADDED",
      expect.anything(),
    );
    expect(xp.award).not.toHaveBeenCalledWith(
      "user-1",
      "DOMAIN_STARTED",
      expect.anything(),
    );
  });

  /** Marks a book READ from TO_READ, with what the finish may also complete. */
  async function finishBook(
    extra: {
      pages?: number | null;
      /** The edition's page count the reader declared for this reading. */
      declaredPages?: number | null;
      goal?: { target: number; updatedAt: Date } | null;
      booksThisYear?: number;
      seriesKey?: string | null;
      saga?: { title: string; works: number } | null;
      finishedAt?: Date;
      timezone?: string | null;
    } = {},
  ) {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce({ status: "TO_READ", favorite: false })
      .mockResolvedValueOnce({ status: "READ", finishedAt: new Date() });
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "READ" });
    const prisma = {
      bookEntry: {
        findUnique,
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          ...makeRow({ id: "e1" }),
          status: "READ",
          editionKey: null,
          referencePageCount: null,
          readingBaselinePage: 0,
          currentPage: 0,
        }),
        upsert,
        count: vi.fn().mockResolvedValue(1),
      },
      bookReading: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: "reading-1",
          number: 1,
          finishedAt: extra.finishedAt ?? new Date("2026-10-05T12:00:00Z"),
          referencePageCount: extra.declaredPages ?? null,
        }),
        update: vi.fn().mockResolvedValue({
          id: "reading-1",
          number: 1,
          finishedAt: extra.finishedAt ?? new Date("2026-10-05T12:00:00Z"),
          referencePageCount: extra.declaredPages ?? null,
        }),
        count: vi.fn().mockResolvedValue(extra.booksThisYear ?? 0),
      },
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ timezone: extra.timezone ?? null }),
      },
      readingGoal: {
        findUnique: vi
          .fn()
          .mockResolvedValue(
            extra.goal ? { id: "goal-1", ...extra.goal } : null,
          ),
      },
      bookItem: {
        findUnique: vi.fn().mockResolvedValue({
          seriesKey: extra.seriesKey ?? null,
          pageCount: extra.pages ?? null,
        }),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const sagas = {
      completed: vi.fn().mockResolvedValue(extra.saga ?? null),
    } as unknown as import("./book-saga.service").BookSagaService;

    const service = new BookLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "book-1" }),
      } as unknown as BookItemService,
      {} as AgeGateService,
      reviews,
      entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
      new BookMilestonesService(
        prisma as never,
        entryEventBus({
          xp: xp as never,
          achievements: stubAchievements() as never,
        }),
        sagas as never,
      ),
      new BookReadingService(
        prisma,
        entryEventBus({ xp, activity, sessionXp: stubSessionXp() }),
      ),
    );

    await service.upsertEntry("user-1", {
      source: "OPEN_LIBRARY",
      sourceId: "ol-1",
      status: "READ",
    } as never);
    lastPrisma = prisma;
    return xp;
  }

  let lastPrisma: PrismaService;

  it("counts a book finished on New Year's Eve evening toward the year it is already, where the reader lives", async () => {
    await finishBook({
      finishedAt: new Date("2026-12-31T23:30:00Z"),
      timezone: "Europe/Paris",
      goal: { target: 12, updatedAt: new Date(Date.now() - 40 * 86_400_000) },
    });

    expect(lastPrisma.readingGoal.findUnique).toHaveBeenCalledWith({
      where: { userId_year: { userId: "user-1", year: 2027 } },
    });
    expect(lastPrisma.bookReading.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          finishedAt: {
            gte: new Date("2026-12-31T23:00:00.000Z"),
            lt: new Date("2027-12-31T23:00:00.000Z"),
          },
        }),
      }),
    );
  });

  it("awards BOOK_FINISHED on the TO_READ -> READ transition, not on other updates", async () => {
    const xp = await finishBook();

    // No page count known: the flat amount.
    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "BOOK_FINISHED",
      "reading-1",
      150,
    );
  });

  it("pays a finished book by its length", async () => {
    const xp = await finishBook({ pages: 48 });

    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "BOOK_FINISHED",
      "reading-1",
      66,
    );
  });

  it("pays by the catalogue's length, whatever page count the reader declared", async () => {
    const xp = await finishBook({ pages: 48, declaredPages: 100_000 });

    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "BOOK_FINISHED",
      "reading-1",
      66,
    );
  });

  it("pays the reading goal it completes, sized by the goal, once it has stood a month", async () => {
    const xp = await finishBook({
      goal: { target: 12, updatedAt: new Date(Date.now() - 40 * 86_400_000) },
      booksThisYear: 12,
    });

    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "READING_GOAL_REACHED",
      "goal-1",
      612,
      {
        title: null,
        href: "/app/books",
        data: { goalTarget: 12, goalYear: 2026 },
      },
    );
  });

  it.each([
    ["set less than a month before it's met", 12, 5],
    ["below the smallest rewarded goal", 2, 40],
  ])("doesn't pay a reading goal %s", async (_case, target, ageDays) => {
    const xp = await finishBook({
      goal: { target, updatedAt: new Date(Date.now() - ageDays * 86_400_000) },
      booksThisYear: 12,
    });

    expect(xp.award).not.toHaveBeenCalledWith(
      "user-1",
      "READING_GOAL_REACHED",
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it("pays the series a finish completes, sized by the series", async () => {
    const xp = await finishBook({
      seriesKey: "OL82563L",
      saga: { title: "Harry Potter", works: 7 },
    });

    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "SAGA_COMPLETED",
      "OL82563L",
      385,
      { title: "Harry Potter", href: "/app/books?vue=sagas", data: {} },
    );
  });
});
