import type { Domain } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { vi } from "vitest";
import type { BookItemService } from "../books/book-item.service";
import type { GameItemService } from "../games/game-item.service";
import type { MediaSummaryResponseDto } from "../media/dto/media-summary-response.dto";
import type { MediaItemService } from "../media/media-item.service";
import type { MediaProgressService } from "../media/media-progress.service";
import type { MusicSummaryResponseDto } from "../music/dto/music-summary-response.dto";
import type { MusicItemService } from "../music/music-item.service";
import type { PodcastItemService } from "../podcasts/podcast-item.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AgeGateService } from "../users/age-gate.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { WorkSearchService } from "./work-search.service";

const DUNE: MediaSummaryResponseDto = {
  source: "TMDB",
  sourceId: "438631",
  type: "MOVIE",
  title: "Dune",
  year: 2021,
  coverUrl: null,
  isAdult: false,
};

const ALBUM: MusicSummaryResponseDto = {
  source: "MUSICBRAINZ",
  sourceId: "0f9c1d6e",
  title: "Dune (Original Motion Picture Soundtrack)",
  artists: ["Hans Zimmer"],
  year: 2021,
  coverUrl: null,
  albumType: "Album",
};

/** Which item table a raw query reads, from its interpolated fragments. */
const readsTable = (values: unknown[], table: string) =>
  values.some((value) => (value as Prisma.Sql)?.sql?.includes(`"${table}"`));

function setup({
  domains = ["MEDIA", "MUSIC"] as Domain[],
  localMedia = [] as object[],
  mediaStatuses = new Map<string, string>(),
} = {}) {
  const queryRaw = vi.fn(
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join("");
      if (!readsTable(values, "MediaItem")) return [];
      return sql.includes("LIMIT") ? localMedia : [];
    },
  );
  const tmdb = { search: vi.fn(async () => [DUNE]) };
  const anilist = { search: vi.fn(async () => []) };
  const media = {
    providerFor: (source: string) => (source === "TMDB" ? tmdb : anilist),
  } as unknown as MediaItemService;
  const music = { search: vi.fn(async () => [ALBUM]) };
  const books = { search: vi.fn(async () => []) };
  const library = {
    statusesBySourceId: vi.fn(async () => mediaStatuses),
  };

  const service = new WorkSearchService(
    { $queryRaw: queryRaw } as unknown as PrismaService,
    {
      getEnabledDomains: async () => domains,
    } as unknown as DomainGateService,
    { allowsAdultContent: async () => false } as unknown as AgeGateService,
    media,
    {} as GameItemService,
    books as unknown as BookItemService,
    music as unknown as MusicItemService,
    {} as PodcastItemService,
    library as unknown as MediaProgressService,
  );

  return { service, queryRaw, tmdb, music, books, library };
}

describe("WorkSearchService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("mixes the domains' catalogues, best match first", async () => {
    const { service } = setup();

    const result = await service.search("u1", "dune", { catalogs: true });

    expect(result.items.map((hit) => hit.href)).toEqual([
      "/app/media/movie/438631",
      "/app/music/0f9c1d6e",
    ]);
    expect(result.unavailable).toEqual([]);
  });

  it("names an album's artists, and leaves a film without", async () => {
    const { service } = setup();

    const { items } = await service.search("u1", "dune", { catalogs: true });

    expect(items.map((hit) => hit.by)).toEqual([null, "Hans Zimmer"]);
  });

  it("names a book by its first author", async () => {
    const { service, books } = setup({ domains: ["BOOKS"] });
    books.search.mockResolvedValueOnce([
      {
        source: "OPEN_LIBRARY",
        sourceId: "OL1W",
        title: "Good Omens",
        authors: ["Terry Pratchett", "Neil Gaiman"],
        year: 1990,
        coverUrl: null,
        isAdult: false,
      },
    ] as never);

    const { items } = await service.search("u1", "good omens", {
      catalogs: true,
    });

    expect(items[0].by).toBe("Terry Pratchett");
  });

  it("keeps each domain's best works, however many another one has", async () => {
    const { service, tmdb } = setup({
      localMedia: Array.from({ length: 10 }, (_, i) => ({
        source: "TMDB",
        sourceId: `local-${i}`,
        kind: "MOVIE",
        title: "Dune",
        imageUrl: null,
        year: 2021,
        isAdult: false,
        trackers: 1,
      })),
    });
    tmdb.search.mockResolvedValueOnce(
      Array.from({ length: 12 }, (_, i) => ({ ...DUNE, sourceId: `${i}` })),
    );

    const result = await service.search("u1", "dune", { catalogs: true });

    expect(result.items.filter((hit) => hit.kind === "MOVIE")).toHaveLength(10);
    expect(result.items.map((hit) => hit.kind)).toContain("MUSIC");
  });

  it("asks a catalogue once for the same query typed again", async () => {
    const { service, tmdb } = setup();

    await service.search("u1", "Dune", { catalogs: true });
    await service.search("u2", "dune ", { catalogs: true });

    expect(tmdb.search).toHaveBeenCalledTimes(1);
  });

  it("answers without a slow catalogue, then with its late answer", async () => {
    vi.useFakeTimers();
    const { service, music } = setup();
    music.search.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve([ALBUM]), 4_000)),
    );

    const first = service.search("u1", "dune", { catalogs: true });
    await vi.advanceTimersByTimeAsync(2_500);
    expect((await first).unavailable).toEqual(["MUSIC"]);
    expect((await first).items.map((hit) => hit.kind)).toEqual(["MOVIE"]);

    await vi.advanceTimersByTimeAsync(2_000);
    const second = await service.search("u1", "dune", { catalogs: true });

    expect(second.items.map((hit) => hit.kind)).toContain("MUSIC");
    expect(music.search).toHaveBeenCalledTimes(1);
  });

  it("shows a work known to the instance once, with the viewer's status", async () => {
    const { service, library } = setup({
      localMedia: [
        {
          source: "TMDB",
          sourceId: "438631",
          kind: "MOVIE",
          title: "Dune",
          imageUrl: null,
          year: 2021,
          isAdult: false,
          trackers: 4,
        },
      ],
      mediaStatuses: new Map([["438631", "COMPLETED"]]),
    });

    const result = await service.search("u1", "dune", { catalogs: true });

    expect(
      result.items.filter((hit) => hit.href === "/app/media/movie/438631"),
    ).toEqual([expect.objectContaining({ status: "COMPLETED" })]);
    // Derived from the episodes, as the library shows it — not the column.
    expect(library.statusesBySourceId).toHaveBeenCalledWith(
      "u1",
      "TMDB",
      "MOVIE",
      ["438631"],
    );
  });

  it("asks no catalogue for the instance's works only", async () => {
    const { service, tmdb, music } = setup();

    await service.search("u1", "dune", { catalogs: false });

    expect(tmdb.search).not.toHaveBeenCalled();
    expect(music.search).not.toHaveBeenCalled();
  });

  it("asks only the books for an ISBN", async () => {
    const { service, tmdb, books } = setup({ domains: ["MEDIA", "BOOKS"] });

    await service.search("u1", "978-2-07-036024-5", { catalogs: true });

    expect(tmdb.search).not.toHaveBeenCalled();
    expect(books.search).toHaveBeenCalledWith("isbn:9782070360245", undefined);
  });

  it("lists the member's latest additions, every domain mixed by date", async () => {
    const row = (title: string, sourceId: string, addedAt: string) => ({
      source: "TMDB",
      sourceId,
      kind: "MOVIE",
      title,
      by: null,
      imageUrl: null,
      year: 2021,
      isAdult: false,
      addedAt: new Date(addedAt),
    });
    const { service, queryRaw } = setup({ domains: ["MEDIA", "MUSIC"] });
    queryRaw.mockImplementation(async (_strings, ...values) => {
      if (!values.includes("u1")) return [];
      if (readsTable(values, "MediaItem"))
        return [
          row("Dune", "438631", "2026-12-20"),
          row("Arrival", "329865", "2026-12-01"),
        ];
      return readsTable(values, "MusicItem") && values.includes(6)
        ? [{ ...row("Dummy", "mb-1", "2026-12-10"), kind: "MUSIC" }]
        : [];
    });

    const hits = await service.recent("u1");

    expect(hits.map((hit) => hit.href)).toEqual([
      "/app/media/movie/438631",
      "/app/music/mb-1",
      "/app/media/movie/329865",
    ]);
  });
});
