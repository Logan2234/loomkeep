import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { AppException } from "../../../common/app.exception";
import { ImportListWriter } from "../../import-list.writer";
import { ImportReviewWriter } from "../../import-review.writer";
import type { ProgressReporter } from "../../import-source";
import { parseImportCsv } from "./csv.parser";
import { CsvImportSource } from "./csv.source";

const progress: ProgressReporter = { setTotal: () => {}, tick: () => {} };

function setup({ tmdb = {}, domains = ["GAMES", "MUSIC", "BOOKS"] } = {}) {
  const prisma = {
    review: { findUnique: vi.fn().mockResolvedValue(null) },
    list: { findMany: vi.fn().mockResolvedValue([]) },
    gameEntry: { upsert: vi.fn() },
    musicEntry: { upsert: vi.fn() },
    bookExternalId: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({ bookItemId: "book-1" }),
    },
    bookEntry: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ id: "entry-1" }),
    },
    bookReading: { createMany: vi.fn() },
  };
  const dune = {
    source: "OPEN_LIBRARY",
    sourceId: "OL1W",
    title: "Dune",
    year: 1965,
    coverUrl: null,
    isAdult: false,
  };
  const bookItems = {
    resolveByIsbns: vi.fn().mockResolvedValue({
      matches: new Map([["9780441172719", dune]]),
      failedIsbns: [],
    }),
    firstMatch: vi.fn(),
    getStoredDetails: vi
      .fn()
      .mockResolvedValue({ summary: dune, editionKey: null, pageCount: 600 }),
    persistDetails: vi.fn().mockResolvedValue({ id: "book-1" }),
  };
  const igdb = {
    search: vi.fn().mockResolvedValue([
      {
        source: "igdb",
        sourceId: "9",
        title: "Hades",
        year: 2018,
        coverUrl: null,
        isAdult: false,
      },
      {
        source: "igdb",
        sourceId: "1",
        title: "Hades",
        year: 2020,
        coverUrl: null,
        isAdult: false,
      },
    ]),
    getDetailsByIds: vi.fn(),
  };
  const musicItems = {
    search: vi.fn().mockResolvedValue([
      {
        source: "musicbrainz",
        sourceId: "mb1",
        title: "Kid A",
        year: 2000,
        coverUrl: null,
        artists: ["Radiohead"],
      },
    ]),
    upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
  };
  const gameItems = {
    upsertFromSource: vi
      .fn()
      .mockResolvedValue({ id: "game-1", isAdult: false }),
  };
  const reviews = { setRating: vi.fn(), upsert: vi.fn() };
  const lists = {
    create: vi.fn().mockResolvedValue({ id: "list-1" }),
    addImportedItems: vi.fn().mockResolvedValue(0),
  };
  const source = new CsvImportSource(
    prisma as never,
    {} as never,
    {} as never,
    bookItems as never,
    gameItems as never,
    igdb as never,
    tmdb as never,
    musicItems as never,
    {} as never,
    new ImportReviewWriter(prisma as never, reviews as never, reviews as never),
    new ImportListWriter(prisma as never, lists as never, lists as never),
    { allowsAdultContent: vi.fn().mockResolvedValue(false) } as never,
    {
      getEnabledDomains: vi.fn().mockResolvedValue(domains),
    } as never,
  );
  return { source, prisma, igdb, gameItems, musicItems, reviews, lists };
}

const CSV = [
  "type,title,year,creator,status,rating,started_at,private_note,review,list",
  "game,Hades,2020,,in_progress,8,2024-06-01,Asphodel next,,Best of",
  "album,Kid A,,Radiohead,completed,10,,,Cold and perfect,Best of",
].join("\n");

describe("CsvImportSource", () => {
  it("finds games and albums, each searchable in its own catalogue", async () => {
    const { source, musicItems } = setup();

    const plan = await source.buildPlan("u1", parseImportCsv(CSV), progress);

    expect(plan.groups.map((group) => group.id)).toEqual(["games", "albums"]);
    const [game, album] = plan.groups.flatMap((group) => group.items);
    // The year picks the 2020 game, not the first hit.
    expect(game).toMatchObject({
      key: "g|0",
      match: { sourceId: "1" },
      searchDomain: "GAMES",
    });
    expect(album).toMatchObject({
      key: "a|0",
      match: { sourceId: "mb1" },
      searchDomain: "MUSIC",
    });
    expect(musicItems.search).toHaveBeenCalledWith("Kid A Radiohead");
    expect(plan.lists).toEqual([{ name: "Best of", itemCount: 2 }]);
  });

  it("flags a series TMDB didn't answer for", async () => {
    const { source } = setup({
      tmdb: { search: vi.fn().mockRejectedValue(new Error("TMDB down")) },
      domains: ["MEDIA"],
    });

    const plan = await source.buildPlan(
      "u1",
      parseImportCsv("type,title,status\nseries,Severance,completed"),
      progress,
    );

    expect(plan.counts).toMatchObject({ matched: 0, apiErrors: 1 });
    expect(plan.groups[0].items[0]).toMatchObject({
      title: "Severance",
      apiError: true,
    });
  });

  it("writes them with status, dates, note, rating and review, then their list", async () => {
    const { source, prisma, reviews, lists } = setup();
    const rows = parseImportCsv(CSV);
    const plan = await source.buildPlan("u1", rows, progress);

    const report = await source.commit(
      "u1",
      rows,
      plan,
      {
        include: new Set(["g|0", "a|0"]),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    expect(prisma.gameEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          gameItemId: "game-1",
          status: "PLAYING",
          notes: "Asphodel next",
          startedAt: new Date("2024-06-01T00:00:00.000Z"),
        }),
      }),
    );
    expect(prisma.musicEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          musicItemId: "album-1",
          status: "LISTENED",
        }),
      }),
    );
    expect(reviews.setRating).toHaveBeenCalledWith("u1", "GAME", "game-1", 8, {
      imported: true,
    });
    expect(reviews.upsert).toHaveBeenCalledWith(
      "u1",
      "MUSIC",
      "album-1",
      { rating: 10, text: "Cold and perfect" },
      { imported: true },
    );
    expect(lists.addImportedItems).toHaveBeenCalledWith("u1", "list-1", [
      { targetType: "GAME", targetId: "game-1", note: null },
      { targetType: "MUSIC", targetId: "album-1", note: null },
    ]);
    expect(report.tiles).toEqual([
      { id: "games", value: 1 },
      { id: "albums", value: 1 },
      { id: "lists", value: 1 },
    ]);
  });

  // The home page and the statistics count playthroughs, not entries.
  it("gives a finished game its playthrough, on the row's dates", async () => {
    const { source, prisma } = setup();
    const rows = parseImportCsv(CSV.replace(",in_progress,", ",completed,"));
    const plan = await source.buildPlan("u1", rows, progress);

    await source.commit(
      "u1",
      rows,
      plan,
      {
        include: new Set(["g|0"]),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    const { create } = prisma.gameEntry.upsert.mock.calls[0][0];
    expect(create).toMatchObject({ status: "COMPLETED" });
    expect(create.playthroughs).toEqual({
      create: {
        number: 1,
        status: "COMPLETED",
        startedAt: create.startedAt,
        finishedAt: create.finishedAt,
      },
    });
  });

  it("puts what isn't out yet on the pile, undated and unrated", async () => {
    const { source, prisma, musicItems, gameItems, reviews } = setup();
    const unreleased = {
      releaseDate: new Date("2999-01-01T00:00:00Z"),
      releaseDatePrecision: "DAY",
    };
    gameItems.upsertFromSource.mockResolvedValue({
      id: "game-1",
      isAdult: false,
      ...unreleased,
    });
    musicItems.upsertFromSource.mockResolvedValue({
      id: "album-1",
      ...unreleased,
    });
    reviews.setRating.mockImplementation((_user: string, type: string) =>
      Promise.reject(
        new AppException(
          HttpStatus.BAD_REQUEST,
          type === "GAME"
            ? ErrorCode.LibraryGameNotReleased
            : ErrorCode.LibraryAlbumNotReleased,
        ),
      ),
    );
    const rows = parseImportCsv(
      [
        "type,title,year,creator,status,rating,finished_at",
        "game,Hades,2020,,completed,8,2024-06-01",
        "album,Kid A,,Radiohead,completed,10,2024-06-01",
      ].join("\n"),
    );
    const plan = await source.buildPlan("u1", rows, progress);

    const report = await source.commit(
      "u1",
      rows,
      plan,
      {
        include: new Set(["g|0", "a|0"]),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    expect(prisma.gameEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: "BACKLOG",
          finishedAt: null,
        }),
      }),
    );
    expect(prisma.musicEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: "TO_LISTEN",
          finishedAt: null,
        }),
      }),
    );
    expect(report.tiles).toEqual([
      { id: "games", value: 1 },
      { id: "albums", value: 1 },
    ]);
  });

  it("writes an album in progress or dropped with the matching status", async () => {
    const { source, prisma } = setup();
    const rows = parseImportCsv(
      [
        "type,title,creator,status",
        "album,Kid A,Radiohead,in_progress",
        "album,Amnesiac,Radiohead,dropped",
      ].join("\n"),
    );
    const plan = await source.buildPlan("u1", rows, progress);

    await source.commit(
      "u1",
      rows,
      plan,
      {
        include: new Set(["a|0", "a|1"]),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    expect(prisma.musicEntry.upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        create: expect.objectContaining({ status: "LISTENING" }),
      }),
    );
    expect(prisma.musicEntry.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        create: expect.objectContaining({ status: "DROPPED" }),
      }),
    );
  });

  it("hands a book to the book importer with the row's status and review", async () => {
    const { source, prisma, reviews, lists } = setup();
    const rows = parseImportCsv(
      [
        "type,title,creator,isbn,status,rating,review,list",
        "book,Dune,Frank Herbert,978-0-441-17271-9,in_progress,9,Spice,Shelf",
      ].join("\n"),
    );
    const plan = await source.buildPlan("u1", rows, progress);

    expect(plan.groups.map((group) => group.id)).toEqual(["books"]);
    const [book] = plan.groups[0].items;
    expect(book).toMatchObject({
      key: "b|b0",
      searchDomain: "BOOKS",
      defaultStatus: null,
      context: { kind: "row", status: "in_progress", rating: 9 },
    });

    const report = await source.commit(
      "u1",
      rows,
      plan,
      {
        include: new Set([book.key]),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    // No status sent from the review: the row's own stands.
    expect(prisma.bookEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "READING" }),
      }),
    );
    expect(reviews.upsert).toHaveBeenCalledWith(
      "u1",
      "BOOK",
      "book-1",
      { rating: 9, text: "Spice" },
      { imported: true },
    );
    expect(lists.addImportedItems).toHaveBeenCalledWith("u1", "list-1", [
      { targetType: "BOOK", targetId: "book-1", note: null },
    ]);
    expect(report.tiles).toEqual([
      { id: "books", value: 1 },
      { id: "lists", value: 1 },
    ]);
  });
});
