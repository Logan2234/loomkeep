import { describe, expect, it, vi } from "vitest";
import { StarterService } from "./starter.service";

type Summary = { sourceId: string; type?: string; title: string };

function make(options: {
  movies?: Summary[];
  series?: Summary[];
  anime?: Summary[];
  games?: Summary[];
  books?: Summary[];
  albums?: Summary[];
  trackedAlbums?: string[];
  podcasts?: Summary[];
  skips?: { kind: string; sourceId: string }[];
}) {
  const page = (items: Summary[] = []) =>
    vi.fn(async (_kind: string, n: number) => ({
      items: n === 1 ? items : [],
      hasMore: false,
    }));
  const card = (s: Summary) => ({
    ...s,
    year: 2000,
    coverUrl: null,
    isAdult: false,
    authors: ["Author"],
  });
  const prisma = {
    starterLot: { findUnique: vi.fn().mockResolvedValue(null) },
    starterSkip: {
      findMany: vi.fn().mockResolvedValue(options.skips ?? []),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    mediaExternalId: { findMany: vi.fn().mockResolvedValue([]) },
    gameExternalId: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ gameItemId: "g1" }),
    },
    bookExternalId: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ bookItemId: "b1" }),
    },
    gameEntry: { upsert: vi.fn(), deleteMany: vi.fn() },
    bookEntry: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ id: "entry" }),
      deleteMany: vi.fn(),
    },
    bookReading: { createMany: vi.fn() },
    musicExternalId: {
      findMany: vi
        .fn()
        .mockResolvedValue(
          (options.trackedAlbums ?? []).map((externalId) => ({ externalId })),
        ),
      findUnique: vi.fn().mockResolvedValue({ musicItemId: "a1" }),
    },
    musicEntry: { upsert: vi.fn(), deleteMany: vi.fn() },
    podcastExternalId: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ podcastItemId: "p1" }),
    },
    podcastEntry: { upsert: vi.fn(), deleteMany: vi.fn() },
  };
  const tmdb = {
    mostVotedPage: vi.fn(async (kind: string, n: number) => {
      const items = {
        movie: options.movies,
        series: options.series,
        anime: options.anime,
      }[kind];
      return page(items)(kind, n);
    }),
  };
  const igdb = {
    mostRatedGames: vi.fn(async (offset: number) =>
      offset === 0 ? (options.games ?? []).map(card) : [],
    ),
  };
  const openLibrary = {
    mostReadPage: vi.fn(async (n: number) =>
      n === 1 ? (options.books ?? []).map(card) : [],
    ),
  };
  const listenBrainz = {
    mostListenedAlbums: vi.fn(async (offset: number) =>
      offset === 0
        ? (options.albums ?? []).map((a) => ({
            sourceId: a.sourceId,
            title: a.title,
            artist: "Artist",
            coverUrl: "cover",
          }))
        : [],
    ),
  };
  const service = new StarterService(
    prisma as never,
    tmdb as never,
    igdb as never,
    openLibrary as never,
    listenBrainz as never,
    {} as never,
    {
      upsertFromSource: vi.fn().mockResolvedValue({ id: "g1", isAdult: false }),
    } as never,
    {
      upsertFromSource: vi
        .fn()
        .mockResolvedValue({ id: "b1", isAdult: false, pageCount: 300 }),
    } as never,
    {
      upsertFromSource: vi.fn().mockResolvedValue({ id: "a1" }),
    } as never,
    {
      upsertFromSource: vi.fn().mockResolvedValue({ id: "p1" }),
      trending: vi.fn(async (_lang: string, page: number) =>
        page === 0
          ? (options.podcasts ?? []).map((show) => ({
              ...show,
              author: "Studio",
              coverUrl: null,
            }))
          : [],
      ),
    } as never,
    { assertEnabled: vi.fn() } as never,
    { allowsAdultContent: vi.fn(), assertAdultAllowed: vi.fn() } as never,
    { emitToUser: vi.fn() } as never,
  );
  return { service, prisma };
}

const works = (prefix: string, type: string, count: number): Summary[] =>
  Array.from({ length: count }, (_, i) => ({
    sourceId: `${prefix}${i}`,
    type,
    title: `${prefix}${i}`,
  }));

describe("StarterService", () => {
  it("deals two films, two series and an anime in turn", async () => {
    const { service } = make({
      movies: works("m", "MOVIE", 20),
      series: works("s", "SERIES", 20),
      anime: works("a", "ANIME", 20),
    });

    const { cards } = await service.deck("me", "MEDIA");

    expect(cards).toHaveLength(10);
    expect(cards.slice(0, 5).map((c) => c.kind)).toEqual([
      "MOVIE",
      "SERIES",
      "MOVIE",
      "ANIME",
      "SERIES",
    ]);
  });

  it("lets the other piles fill a lot when one runs short", async () => {
    const { service } = make({
      movies: works("m", "MOVIE", 20),
      anime: works("a", "ANIME", 1),
    });

    const { cards } = await service.deck("me", "MEDIA");

    expect(cards).toHaveLength(10);
    expect(cards.filter((c) => c.kind === "ANIME")).toHaveLength(1);
  });

  it("leaves out the works skipped before", async () => {
    const { service } = make({
      games: works("g", "GAME", 3),
      skips: [{ kind: "GAME", sourceId: "g1" }],
    });

    const { cards } = await service.deck("me", "GAMES");

    expect(cards.map((c) => c.sourceId)).toEqual(["g0", "g2"]);
  });

  it("names a book's author", async () => {
    const { service } = make({ books: works("b", "BOOK", 1) });

    const { cards } = await service.deck("me", "BOOKS");

    expect(cards).toEqual([
      expect.objectContaining({ kind: "BOOK", creator: "Author" }),
    ]);
  });

  it("records a skip without touching the library", async () => {
    const { service, prisma } = make({});

    await service.answer("me", { kind: "GAME", sourceId: "7", answer: "SKIP" });

    expect(prisma.starterSkip.createMany).toHaveBeenCalled();
    expect(prisma.gameEntry.upsert).not.toHaveBeenCalled();
  });

  it("adds a played game as a favourite", async () => {
    const { service, prisma } = make({});

    await service.answer("me", {
      kind: "GAME",
      sourceId: "7",
      answer: "SEEN",
      favorite: true,
    });

    expect(prisma.gameEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: "COMPLETED",
          favorite: true,
          playthroughs: {
            create: expect.objectContaining({ number: 1, status: "COMPLETED" }),
          },
        }),
      }),
    );
  });

  it("adds a read book fully read, with one finished reading", async () => {
    const { service, prisma } = make({});

    await service.answer("me", {
      kind: "BOOK",
      sourceId: "OL1W",
      answer: "SEEN",
    });

    expect(prisma.bookEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "READ", currentPage: 300 }),
      }),
    );
    expect(prisma.bookReading.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ number: 1, status: "COMPLETED" })],
    });
  });

  it("adds a book to read without a reading", async () => {
    const { service, prisma } = make({});

    await service.answer("me", {
      kind: "BOOK",
      sourceId: "OL1W",
      answer: "WANT",
    });

    expect(prisma.bookReading.createMany).not.toHaveBeenCalled();
  });

  it("takes back a game or a book answer", async () => {
    const { service, prisma } = make({});

    await service.undo("me", { kind: "GAME", sourceId: "7" });
    await service.undo("me", { kind: "BOOK", sourceId: "OL1W" });

    expect(prisma.gameEntry.deleteMany).toHaveBeenCalledWith({
      where: { userId: "me", gameItemId: "g1" },
    });
    expect(prisma.bookEntry.deleteMany).toHaveBeenCalled();
  });

  it("deals the most listened albums the user doesn't track, by their artist", async () => {
    const { service } = make({
      albums: works("rg", "ALBUM", 3),
      trackedAlbums: ["rg1"],
    });

    const { cards } = await service.deck("me", "MUSIC");

    expect(cards).toEqual([
      {
        kind: "ALBUM",
        sourceId: "rg0",
        title: "rg0",
        year: null,
        coverUrl: "cover",
        creator: "Artist",
      },
      expect.objectContaining({ sourceId: "rg2" }),
    ]);
  });

  it("deals the trending podcasts but those skipped, by who makes them", async () => {
    const { service } = make({
      podcasts: works("p", "PODCAST", 2),
      skips: [{ kind: "PODCAST", sourceId: "p0" }],
    });

    const { cards } = await service.deck("me", "PODCASTS", "fr");

    expect(cards).toEqual([
      expect.objectContaining({
        kind: "PODCAST",
        sourceId: "p1",
        creator: "Studio",
      }),
    ]);
  });

  it("follows a podcast answered seen from now on, and takes it back", async () => {
    const { service, prisma } = make({});
    const card = { kind: "PODCAST", sourceId: "guid" } as const;

    await service.answer("me", { ...card, answer: "SEEN", favorite: true });
    await service.answer("me", { ...card, answer: "WANT" });
    await service.undo("me", card);

    expect(
      prisma.podcastEntry.upsert.mock.calls.map(([args]) => args.create),
    ).toEqual([
      expect.objectContaining({
        status: "LISTENING",
        favorite: true,
        startedAt: expect.any(Date),
      }),
      expect.objectContaining({ status: "TO_LISTEN", startedAt: null }),
    ]);
    expect(prisma.podcastEntry.deleteMany).toHaveBeenCalledWith({
      where: { userId: "me", podcastItemId: "p1" },
    });
  });

  it("adds a listened album as a favourite, with no listen date", async () => {
    const { service, prisma } = make({});

    await service.answer("me", {
      kind: "ALBUM",
      sourceId: "rg1",
      answer: "SEEN",
      favorite: true,
    });

    expect(prisma.musicEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          musicItemId: "a1",
          status: "LISTENED",
          favorite: true,
          startedAt: null,
          finishedAt: null,
        }),
      }),
    );
  });

  it("adds an album to listen to, and takes it back", async () => {
    const { service, prisma } = make({});

    await service.answer("me", {
      kind: "ALBUM",
      sourceId: "rg1",
      answer: "WANT",
    });
    await service.undo("me", { kind: "ALBUM", sourceId: "rg1" });

    expect(prisma.musicEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "TO_LISTEN" }),
      }),
    );
    expect(prisma.musicEntry.deleteMany).toHaveBeenCalledWith({
      where: { userId: "me", musicItemId: "a1" },
    });
  });

  it("takes back a skipped album, which never reached the catalogue", async () => {
    const { service, prisma } = make({});
    prisma.musicExternalId.findUnique.mockResolvedValue(null);

    await service.undo("me", { kind: "ALBUM", sourceId: "rg9" });

    expect(prisma.starterSkip.deleteMany).toHaveBeenCalledWith({
      where: { userId: "me", kind: "ALBUM", sourceId: "rg9" },
    });
    expect(prisma.musicEntry.deleteMany).not.toHaveBeenCalled();
  });
});
