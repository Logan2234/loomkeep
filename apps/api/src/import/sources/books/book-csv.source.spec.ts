import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { vi, type Mock } from "vitest";
import type { BookItemService } from "../../../books/book-item.service";
import type { BookSummaryResponseDto } from "../../../books/dto/book-summary-response.dto";
import { AppException } from "../../../common/app.exception";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AgeGateService } from "../../../users/age-gate.service";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import { ImportJobService } from "../../import-job.service";
import { ImportReviewWriter } from "../../import-review.writer";
import { ImportRunService } from "../../import-run.service";
import { StoryGraphImportSource } from "./storygraph.source";

const HEADER =
  "Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?";

function summary(
  over: Partial<BookSummaryResponseDto> = {},
): BookSummaryResponseDto {
  return {
    source: "OPEN_LIBRARY",
    sourceId: "G1W",
    title: "A Book",
    authors: ["Someone"],
    year: 2000,
    coverUrl: null,
    isAdult: false,
    ...over,
  };
}

function setup(
  overrides: {
    firstMatch?: Mock;
    resolveByIsbns?: Mock;
    getStoredDetails?: Mock;
    inLibraryRefs?: {
      source: string;
      externalId: string;
      bookItemId: string;
    }[];
    ownedEntries?: { bookItemId: string }[];
    existingEntry?: ({ id: string } & Record<string, unknown>) | null;
    existingReview?: { id: string } | null;
    allowAdult?: boolean;
  } = {},
) {
  const getStoredDetails = overrides.getStoredDetails ?? vi.fn();
  const bookItemService = {
    firstMatch: overrides.firstMatch ?? vi.fn().mockResolvedValue(null),
    resolveByIsbns:
      overrides.resolveByIsbns ??
      vi.fn().mockResolvedValue({ matches: new Map(), failedIsbns: [] }),
    providerFor: vi.fn().mockReturnValue({ getStoredDetails }),
    persistDetails: vi.fn().mockResolvedValue({ id: "item-1" }),
  };
  const upsert = vi.fn().mockResolvedValue({ id: "entry-1" });
  const createMany = vi.fn().mockResolvedValue({ count: 0 });
  const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
  const prisma = {
    bookExternalId: {
      findMany: vi.fn().mockResolvedValue(overrides.inLibraryRefs ?? []),
    },
    bookEntry: {
      findMany: vi.fn().mockResolvedValue(overrides.ownedEntries ?? []),
      findUnique: vi.fn().mockResolvedValue(overrides.existingEntry ?? null),
      upsert,
      deleteMany,
    },
    bookReading: { createMany },
    review: {
      findUnique: vi.fn().mockResolvedValue(overrides.existingReview ?? null),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: "test@example.com" }),
    },
    importRun: { create: vi.fn(), upsert: vi.fn() },
    importAnalysisCounter: {
      upsert: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const ageGate = {
    allowsAdultContent: vi.fn().mockResolvedValue(overrides.allowAdult ?? true),
  };

  const reviews = { setRating: vi.fn().mockResolvedValue(undefined) };
  const source = new StoryGraphImportSource(
    prisma as unknown as PrismaService,
    bookItemService as unknown as BookItemService,
    ageGate as unknown as AgeGateService,
    new ImportReviewWriter(prisma as never, reviews as never, reviews as never),
  );
  const service = new ImportJobService(
    [source],
    prisma as unknown as PrismaService,
    {} as never,
    {
      emitToUser: vi.fn(),
      isOnline: vi.fn().mockResolvedValue(true),
    } as never,
    { create: vi.fn() } as never,
    { importFailed: vi.fn() } as never,
    new ImportRunService(
      prisma as unknown as PrismaService,
      { award: vi.fn(), awardMany: vi.fn(), revokeBySource: vi.fn() } as never,
      { evaluate: vi.fn() } as never,
      {
        emitToUser: vi.fn(),
        isOnline: vi.fn().mockResolvedValue(true),
      } as never,
    ),
  );
  return { service, bookItemService, upsert, createMany, deleteMany, reviews };
}

async function runToEnd(
  service: ImportJobService,
  userId: string,
  jobId: string,
) {
  for (let i = 0; i < 100; i++) {
    if (service.getJob(userId, jobId).status !== "running") break;
    await new Promise((resolve) => setImmediate(resolve));
  }

  return service.getJob(userId, jobId);
}

function items(plan: ImportPlanResponseDto): ImportPlanItemResponseDto[] {
  return plan.groups.flatMap((g) => g.items);
}

function byKey(
  plan: ImportPlanResponseDto,
  key: string,
): ImportPlanItemResponseDto | undefined {
  return items(plan).find((it) => it.key === key);
}

async function analyze(service: ImportJobService, csv: string) {
  const { id } = await service.startAnalyze("user-1", "storygraph", {
    input: csv,
  });
  return runToEnd(service, "user-1", id);
}

describe("BookCsvSource (via StoryGraphImportSource)", () => {
  it("resolves rows, groups by status and reports the unmatched", async () => {
    const resolveByIsbns = vi.fn().mockResolvedValue({
      matches: new Map([
        ["9782228937597", summary({ sourceId: "OL1W", title: "First" })],
      ]),
      failedIsbns: [],
    });
    const firstMatch = vi
      .fn()
      .mockResolvedValueOnce(summary({ sourceId: "G-2", title: "Second" }))
      .mockResolvedValueOnce(null); // Unmatched.
    const { service } = setup({ firstMatch, resolveByIsbns });

    const csv = [
      HEADER,
      'Résister,Salomé Saqué,"",9782228937597,paperback,read,2025/07/23,2025/03/31,2025/02/01-2025/03/31,1,"",fast,,,,,,4.0,"","","","",Yes',
      'Findable,Author One,"",,digital,to-read,2025/01/01,"","",0,"",,,,,,,,"","","","",Yes',
      'Nowhere,Author Two,"",,digital,to-read,2025/01/01,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const job = await analyze(service, csv);

    expect(job.status).toBe("completed");
    expect(job.plan!.counts).toEqual({
      total: 3,
      matched: 2,
      unresolved: 1,
      apiErrors: 0,
    });
    // Grouped by the CSV's own status.
    expect(job.plan!.groups.map((g) => g.id).sort()).toEqual([
      "READ",
      "TO_READ",
    ]);
    expect(byKey(job.plan!, "b0")).toMatchObject({
      sourceTitle: "Résister",
      context: { kind: "book", rating: 8 },
      defaultStatus: "READ",
      include: true,
      match: { source: "OPEN_LIBRARY", sourceId: "OL1W" },
    });
    expect(byKey(job.plan!, "b2")).toMatchObject({
      sourceTitle: "Nowhere",
      match: null,
      include: false,
    });
  });

  it("counts API failures separately from genuine non-matches", async () => {
    const firstMatch = vi
      .fn()
      .mockResolvedValueOnce(summary({ sourceId: "OL1W" }))
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockResolvedValueOnce(null);
    const { service } = setup({ firstMatch });

    const csv = [
      HEADER,
      'First,X,"",,digital,to-read,2025/01/01,"","",0,"",,,,,,,,"","","","",Yes',
      'Second,X,"",,digital,to-read,2025/01/01,"","",0,"",,,,,,,,"","","","",Yes',
      'Third,X,"",,digital,to-read,2025/01/01,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const job = await analyze(service, csv);

    expect(job.plan!.counts).toMatchObject({
      matched: 1,
      unresolved: 2,
      apiErrors: 1,
    });
  });

  it("flags books already in the user's library by (source, id)", async () => {
    const { service } = setup({
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL-DUPW" })]]),
        failedIsbns: [],
      }),
      inLibraryRefs: [
        {
          source: "OPEN_LIBRARY",
          externalId: "OL-DUPW",
          bookItemId: "item-dup",
        },
      ],
      ownedEntries: [{ bookItemId: "item-dup" }],
    });

    const csv = [
      HEADER,
      'Dup,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const job = await analyze(service, csv);

    const item = byKey(job.plan!, "b0")!;
    expect(item.alreadyInLibrary).toBe(true);
    expect(item.include).toBe(false); // already tracked → unchecked by default
  });

  it("skips adult titles in the plan when the account is not opted in", async () => {
    const { service } = setup({
      allowAdult: false,
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([
          ["9782228937597", summary({ sourceId: "G-ADULT", isAdult: true })],
        ]),
        failedIsbns: [],
      }),
    });

    const csv = [
      HEADER,
      'Adult,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const job = await analyze(service, csv);

    expect(items(job.plan!)).toHaveLength(0);
    expect(job.plan!.counts.matched).toBe(0);
  });

  it("commit persists metadata, marks finished books fully read, and backfills reading cycles", async () => {
    const getStoredDetails = vi.fn().mockResolvedValue({
      summary: summary({ sourceId: "OL1W" }),
      overview: null,
      genres: [],
      pageCount: 320,
      releaseDate: null,
      externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
    });
    const { service, bookItemService, upsert, createMany, reviews } = setup({
      getStoredDetails,
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
        failedIsbns: [],
      }),
    });

    const csv = [
      HEADER,
      'Résister,Salomé Saqué,"",9782228937597,paperback,read,2025/07/23,2025/03/31,2025/02/01-2025/03/31,3,"",fast,,,,,,4.0,loved it,"","","",Yes',
    ].join("\n");
    const analyzed = await service.startAnalyze("user-1", "storygraph", {
      input: csv,
    });
    await runToEnd(service, "user-1", analyzed.id);

    const committed = service.commit("user-1", "storygraph", analyzed.id, {
      include: ["b0"],
    });
    const job = await runToEnd(service, "user-1", committed.id);

    expect(job.status).toBe("completed");
    expect(bookItemService.providerFor).toHaveBeenCalled();
    const data = upsert.mock.calls[0][0].create;
    expect(data).toMatchObject({
      status: "READ",
      notes: "loved it",
      currentPage: 320,
      ownershipStatus: "PHYSICAL",
    });
    expect(data.finishedAt).toEqual(new Date("2025-03-31T00:00:00.000Z"));
    // The rating now lands in Review (source of truth), not on the entry.
    expect(reviews.setRating).toHaveBeenCalledWith(
      "user-1",
      "BOOK",
      expect.any(String),
      8,
      { imported: true },
    );
    // Read Count 3 becomes three completed historical reading cycles. The
    // source dates the last one only: the others would count as books read
    // that year too.
    const undated = { status: "COMPLETED", startedAt: null, finishedAt: null };
    expect(createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        bookEntryId: "entry-1",
        number: 1,
        ...undated,
      }),
      expect.objectContaining({ number: 2, ...undated }),
      expect.objectContaining({
        number: 3,
        status: "COMPLETED",
        finishedAt: new Date("2025-03-31T00:00:00.000Z"),
      }),
    ]);
  });

  it("commit does not backfill replays when the entry already exists", async () => {
    const getStoredDetails = vi.fn().mockResolvedValue({
      summary: summary({ sourceId: "OL1W" }),
      overview: null,
      genres: [],
      pageCount: 320,
      releaseDate: null,
      externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
    });
    const { service, createMany } = setup({
      getStoredDetails,
      existingEntry: { id: "entry-1" },
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
        failedIsbns: [],
      }),
    });

    const csv = [
      HEADER,
      'Résister,Salomé Saqué,"",9782228937597,paperback,read,2025/07/23,2025/03/31,"",3,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const analyzed = await service.startAnalyze("user-1", "storygraph", {
      input: csv,
    });
    await runToEnd(service, "user-1", analyzed.id);
    const committed = service.commit("user-1", "storygraph", analyzed.id, {
      include: ["b0"],
    });
    await runToEnd(service, "user-1", committed.id);

    expect(createMany).not.toHaveBeenCalled();
  });

  // A book being read at page 200 went back to "to read" at page 0, its notes
  // and dates replaced, when a later export still listed it there (audit
  // 2026-11-17, DET-01). Media already merged this way.
  describe("re-importing a book the user already tracks", () => {
    async function commitOver(
      existingEntry: { id: string } & Record<string, unknown>,
      readStatus: string,
      rating = "",
    ) {
      const getStoredDetails = vi.fn().mockResolvedValue({
        summary: summary({ sourceId: "OL1W" }),
        overview: null,
        genres: [],
        pageCount: 320,
        releaseDate: null,
        externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
      });
      const { service, upsert, reviews } = setup({
        getStoredDetails,
        existingEntry,
        existingReview: { id: "review-1" },
        resolveByIsbns: vi.fn().mockResolvedValue({
          matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
          failedIsbns: [],
        }),
      });
      const csv = [
        HEADER,
        `Résister,Salomé Saqué,"",9782228937597,"",${readStatus},2025/07/23,2025/03/31,2025/02/01-2025/03/31,1,"",,,,,,,${rating},their note,"","","",""`,
      ].join("\n");
      const analyzed = await analyze(service, csv);
      const committed = service.commit("user-1", "storygraph", analyzed.id, {
        include: ["b0"],
      });
      await runToEnd(service, "user-1", committed.id);
      return { update: upsert.mock.calls[0][0].update, reviews };
    }

    const READING = {
      id: "entry-1",
      status: "READING",
      notes: "my note",
      startedAt: new Date("2024-01-01T00:00:00.000Z"),
      finishedAt: null,
      ownershipStatus: "PHYSICAL",
      currentPage: 200,
      loans: [],
    };

    it("keeps its status, progress, notes and dates when the source is behind", async () => {
      const { update } = await commitOver(READING, "to-read");

      expect(update.status).toBe("READING");
      expect(update.currentPage).toBeUndefined();
      expect(update.readingBaselinePage).toBeUndefined();
      expect(update.notes).toBeUndefined();
      expect(update.startedAt).toBeUndefined();
      // A source that says nothing about ownership leaves the user's copy alone.
      expect(update.ownershipStatus).toBeUndefined();
    });

    it("moves it forward to read, fully progressed, and fills only the empty dates", async () => {
      const { update } = await commitOver(READING, "read");

      expect(update).toMatchObject({ status: "READ", currentPage: 320 });
      expect(update.startedAt).toBeUndefined();
      expect(update.finishedAt).toEqual(new Date("2025-03-31T00:00:00.000Z"));
    });

    it("keeps the rating the user already gave", async () => {
      const { reviews } = await commitOver(READING, "read", "2.0");

      expect(reviews.setRating).not.toHaveBeenCalled();
    });
  });

  it("commit skips adult titles even if their key is included", async () => {
    const getStoredDetails = vi.fn().mockResolvedValue({
      summary: summary({ sourceId: "OL1W", isAdult: true }),
      overview: null,
      genres: [],
      pageCount: 320,
      releaseDate: null,
      externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
    });
    // The plan resolves it (opted-in during analyze), but commit re-checks with
    // adult disabled → skipped.
    const { service, upsert } = setup({
      getStoredDetails,
      allowAdult: false,
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
        failedIsbns: [],
      }),
    });

    const csv = [
      HEADER,
      'X,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const analyzed = await service.startAnalyze("user-1", "storygraph", {
      input: csv,
    });
    const plan = await runToEnd(service, "user-1", analyzed.id);
    // Adult filtered from plan while opted-out — nothing to include; force the id.
    const key = items(plan.plan!)[0]?.key ?? "b0";
    const committed = service.commit("user-1", "storygraph", analyzed.id, {
      include: [key],
    });
    await runToEnd(service, "user-1", committed.id);

    expect(upsert).not.toHaveBeenCalled();
  });

  // Overwrite used to empty the whole book library before the first write
  // (audit 2026-11-17, BUG-04): a book is now replaced just before its own
  // write, the rest only once every book is in.
  it("commit with overwrite replaces each book as it goes, and the rest once all are in", async () => {
    const getStoredDetails = vi.fn().mockResolvedValue({
      summary: summary({ sourceId: "OL1W" }),
      overview: null,
      genres: [],
      pageCount: 100,
      releaseDate: null,
      externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
    });
    const { service, deleteMany } = setup({
      getStoredDetails,
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
        failedIsbns: [],
      }),
    });

    const csv = [
      HEADER,
      'X,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const analyzed = await service.startAnalyze("user-1", "storygraph", {
      input: csv,
    });
    await runToEnd(service, "user-1", analyzed.id);
    const committed = service.commit("user-1", "storygraph", analyzed.id, {
      include: ["b0"],
      overwrite: true,
    });
    const job = await runToEnd(service, "user-1", committed.id);

    expect(deleteMany).not.toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", bookItemId: "item-1" },
    });
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { userId: "user-1", bookItemId: { notIn: ["item-1"] } },
    });
    expect(job.report!.overwrite).toBe(true);
    expect(job.report!.tiles).toMatchObject([{ id: "READ", value: 1 }]);
  });

  // A book the catalogue no longer knows used to vanish from the report
  // while the run counted as a success, and a provider outage did the same
  // (audit 2026-11-17, BUG-05).
  describe("a book whose details can't be fetched at commit", () => {
    const csv = [
      HEADER,
      'X,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");

    async function commitWith(failure: AppException) {
      const { service } = setup({
        getStoredDetails: vi.fn().mockRejectedValue(failure),
        resolveByIsbns: vi.fn().mockResolvedValue({
          matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
          failedIsbns: [],
        }),
      });
      const analyzed = await service.startAnalyze("user-1", "storygraph", {
        input: csv,
      });
      await runToEnd(service, "user-1", analyzed.id);
      const committed = service.commit("user-1", "storygraph", analyzed.id, {
        include: ["b0"],
      });
      return runToEnd(service, "user-1", committed.id);
    }

    it("is counted as not found when the catalogue no longer has it", async () => {
      const job = await commitWith(
        new AppException(HttpStatus.NOT_FOUND, ErrorCode.CatalogItemNotFound),
      );

      expect(job.status).toBe("completed");
      expect(job.report!.tiles).toContainEqual(
        expect.objectContaining({ id: "notFound", value: 1 }),
      );
    });

    it("leaves the library alone under overwrite when no book could be written", async () => {
      const { service, deleteMany } = setup({
        getStoredDetails: vi
          .fn()
          .mockRejectedValue(
            new AppException(
              HttpStatus.NOT_FOUND,
              ErrorCode.CatalogItemNotFound,
            ),
          ),
        resolveByIsbns: vi.fn().mockResolvedValue({
          matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
          failedIsbns: [],
        }),
      });
      const analyzed = await service.startAnalyze("user-1", "storygraph", {
        input: csv,
      });
      await runToEnd(service, "user-1", analyzed.id);
      const committed = service.commit("user-1", "storygraph", analyzed.id, {
        include: ["b0"],
        overwrite: true,
      });
      const job = await runToEnd(service, "user-1", committed.id);

      expect(job.status).toBe("completed");
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it("fails the import on a provider outage, so it can be run again", async () => {
      const job = await commitWith(
        new AppException(
          HttpStatus.BAD_GATEWAY,
          ErrorCode.CatalogProviderUnavailable,
        ),
      );

      expect(job.status).toBe("failed");
    });
  });

  // A book read without a date (common on Babelio and Goodreads) got a
  // reading finished "today": a whole library landed in this year's stats
  // and reading goal (audit 2026-11-17, BUG-42).
  it("leaves the finish date empty for a book read without one", async () => {
    const { service, createMany } = setup({
      getStoredDetails: vi.fn().mockResolvedValue({
        summary: summary({ sourceId: "OL1W" }),
        overview: null,
        genres: [],
        pageCount: 100,
        releaseDate: null,
        externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
      }),
      resolveByIsbns: vi.fn().mockResolvedValue({
        matches: new Map([["9782228937597", summary({ sourceId: "OL1W" })]]),
        failedIsbns: [],
      }),
    });
    const csv = [
      HEADER,
      'X,Author,"",9782228937597,paperback,read,2025/07/23,"","",0,"",,,,,,,,"","","","",Yes',
    ].join("\n");
    const analyzed = await service.startAnalyze("user-1", "storygraph", {
      input: csv,
    });
    await runToEnd(service, "user-1", analyzed.id);
    const committed = service.commit("user-1", "storygraph", analyzed.id, {
      include: ["b0"],
    });
    await runToEnd(service, "user-1", committed.id);

    const [{ data }] = createMany.mock.calls[0];
    expect(data[0]).toMatchObject({ status: "COMPLETED", finishedAt: null });
  });
});
