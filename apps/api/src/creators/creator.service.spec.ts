import { ErrorCode } from "@loomkeep/shared/catalog";
import { CreatorCreditKind } from "@loomkeep/shared/contracts";
import { MediaType } from "@loomkeep/shared/enums";
import { vi } from "vitest";
import type { BookSagaService } from "../books/book-saga.service";
import type { OpenLibraryProvider } from "../books/providers/open-library.provider";
import type { GameSagaService } from "../games/game-saga.service";
import type { IgdbProvider } from "../games/providers/igdb.provider";
import type { MediaProgressService } from "../media/media-progress.service";
import { TmdbCreatorProvider } from "../media/providers/tmdb-creator.provider";
import type { MusicArtistService } from "../music/music-artist.service";
import type { MusicLibraryService } from "../music/music-library.service";
import type { AgeGateService } from "../users/age-gate.service";
import type {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../work/dto/person-page-response.dto";
import { CreatorService } from "./creator.service";

function work(
  overrides: Partial<CreatorWorkResponseDto>,
): CreatorWorkResponseDto {
  return {
    domain: "MEDIA",
    type: MediaType.MOVIE,
    sourceId: "1",
    title: "Work",
    year: 2020,
    releaseDate: "2020-01-01",
    coverUrl: null,
    isAdult: false,
    jobs: [],
    character: null,
    episodeCount: null,
    genreIds: [],
    upcoming: false,
    kind: CreatorCreditKind.WORK,
    editionCount: null,
    series: null,
    versionKind: null,
    status: null,
    ...overrides,
  };
}

function page(works: CreatorWorkResponseDto[]): PersonPageResponseDto {
  return {
    source: "tmdb",
    id: "137427",
    name: "Denis Villeneuve",
    photoUrl: null,
    photoCredit: null,
    description: null,
    descriptionSource: null,
    isGroup: false,
    birthday: null,
    deathday: null,
    placeOfBirth: null,
    knownFor: "DIRECTING",
    alsoKnownAs: [],
    imdbId: null,
    wikidataId: null,
    homepage: null,
    groups: [{ key: "DIRECTING", works }],
    rareCount: 0,
  };
}

function setup(person: PersonPageResponseDto, allowAdult = false) {
  const tmdb = {
    getPersonPage: vi.fn().mockResolvedValue(person),
    getStudioPage: vi.fn().mockResolvedValue({
      kind: "NETWORK",
      id: "49",
      name: "HBO",
      knownFor: [work({ type: MediaType.SERIES, sourceId: "438631" })],
    }),
    getStudioWorks: vi.fn().mockResolvedValue({
      items: [work({ sourceId: "438631" }), work({ sourceId: "7" })],
      hasMore: true,
      total: 177,
    }),
  };
  const library = {
    statusesBySourceId: vi.fn(
      async (_user: string, _source: string, type: MediaType) =>
        new Map(
          type === MediaType.MOVIE
            ? [["438631", "COMPLETED"]]
            : [["438631", "WATCHING"]],
        ),
    ),
  };
  const ageGate = { allowsAdultContent: vi.fn().mockResolvedValue(allowAdult) };
  const openLibrary = { getAuthorPage: vi.fn().mockResolvedValue(person) };
  const bookSagas = {
    statusesBySourceId: vi
      .fn()
      .mockResolvedValue(new Map([["OL45804W", "READ"]])),
  };
  // A big publisher: 1,822 games with a page of their own.
  const igdb = {
    getCompanyPage: vi.fn().mockResolvedValue({
      page: {
        source: "igdb",
        kind: "COMPANY",
        id: "70",
        name: "Nintendo",
        developedCount: 600,
        publishedCount: 1822,
        knownFor: [work({ domain: "GAMES", type: null, sourceId: "7346" })],
      },
      gameIds: { DEVELOPED: [7346], PUBLISHED: [7346, 1029] },
    }),
    getFranchisePage: vi.fn().mockResolvedValue({
      page: {
        source: "igdb",
        id: "596",
        name: "The Legend of Zelda",
        coverUrl: null,
        gameCount: 22,
        knownFor: [work({ domain: "GAMES", type: null, sourceId: "7346" })],
      },
      gameIds: [7346, 1029],
    }),
    getGamesByIds: vi.fn(async () => [
      work({ domain: "GAMES", type: null, sourceId: "7346" }),
      work({ domain: "GAMES", type: null, sourceId: "1029" }),
    ]),
  };
  const musicArtists = {
    getArtistPage: vi.fn().mockResolvedValue({
      ...person,
      source: "musicbrainz",
      groups: [
        {
          key: "ALBUMS",
          works: [
            work({ domain: "MUSIC", type: null, sourceId: "discovery" }),
            work({ domain: "MUSIC", type: null, sourceId: "homework" }),
          ],
        },
      ],
    }),
  };
  const musicLibrary = {
    statusesBySourceId: vi
      .fn()
      .mockResolvedValue(new Map([["discovery", "LISTENED"]])),
  };
  const gameSagas = {
    statusesBySourceId: vi
      .fn()
      .mockResolvedValue(new Map([["7346", "COMPLETED"]])),
  };
  const service = new CreatorService(
    tmdb as unknown as TmdbCreatorProvider,
    openLibrary as unknown as OpenLibraryProvider,
    igdb as unknown as IgdbProvider,
    library as unknown as MediaProgressService,
    bookSagas as unknown as BookSagaService,
    gameSagas as unknown as GameSagaService,
    ageGate as unknown as AgeGateService,
    musicArtists as unknown as MusicArtistService,
    musicLibrary as unknown as MusicLibraryService,
  );
  return {
    service,
    tmdb,
    igdb,
    library,
    openLibrary,
    bookSagas,
    ageGate,
    musicArtists,
  };
}

describe("CreatorService.getPerson", () => {
  it("gives an artist's page with the viewer's status of each album (MUS-31)", async () => {
    const { service, musicArtists } = setup(page([]));

    const artist = await service.getPerson(
      "user-1",
      "musicbrainz",
      "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
      "fr",
    );

    expect(musicArtists.getArtistPage).toHaveBeenCalledWith(
      "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
      "fr",
    );
    expect(artist.groups[0].works.map((w) => [w.sourceId, w.status])).toEqual([
      ["discovery", "LISTENED"],
      ["homework", null],
    ]);
  });

  it("reads films and series statuses separately: their TMDB ids overlap", async () => {
    const { service, library } = setup(
      page([
        work({ type: MediaType.MOVIE, sourceId: "438631" }),
        work({ type: MediaType.SERIES, sourceId: "438631" }),
        work({ type: MediaType.MOVIE, sourceId: "7" }),
      ]),
    );

    const result = await service.getPerson("u1", "tmdb", "137427", "fr");

    expect(result.groups[0].works.map((w) => [w.type, w.status])).toEqual([
      [MediaType.MOVIE, "COMPLETED"],
      [MediaType.SERIES, "WATCHING"],
      [MediaType.MOVIE, null],
    ]);
    expect(library.statusesBySourceId).toHaveBeenCalledWith(
      "u1",
      "TMDB",
      MediaType.MOVIE,
      ["438631", "7"],
    );
    expect(library.statusesBySourceId).toHaveBeenCalledWith(
      "u1",
      "TMDB",
      MediaType.SERIES,
      ["438631"],
    );
  });

  it("leaves adult works out, and a group emptied by it, unless the account allows them", async () => {
    const person = page([work({ sourceId: "9", isAdult: true })]);

    const hidden = await setup(person).service.getPerson("u1", "tmdb", "1");
    const shown = await setup(person, true).service.getPerson(
      "u1",
      "tmdb",
      "1",
    );

    expect(hidden.groups).toEqual([]);
    expect(shown.groups[0].works).toHaveLength(1);
  });

  it("caches the page per language but never the viewer's statuses", async () => {
    const { service, tmdb, library } = setup(
      page([work({ sourceId: "438631" })]),
    );

    const first = await service.getPerson("u1", "tmdb", "137427", "fr");
    library.statusesBySourceId.mockResolvedValue(new Map());
    const second = await service.getPerson("u2", "tmdb", "137427", "fr");
    await service.getPerson("u1", "tmdb", "137427", "en");

    expect(first.groups[0].works[0].status).toBe("COMPLETED");
    expect(second.groups[0].works[0].status).toBeNull();
    expect(tmdb.getPersonPage).toHaveBeenCalledTimes(2);
  });

  it("reads an Open Library author's books with the viewer's reading statuses", async () => {
    const author = {
      ...page([
        work({ domain: "BOOKS", type: null, sourceId: "OL45804W" }),
        work({ domain: "BOOKS", type: null, sourceId: "OL45805W" }),
      ]),
      source: "openlibrary" as const,
    };
    const { service, openLibrary, bookSagas, tmdb } = setup(author);

    const result = await service.getPerson(
      "u1",
      "openlibrary",
      "OL25712A",
      "fr",
    );

    expect(openLibrary.getAuthorPage).toHaveBeenCalledWith("OL25712A", "fr");
    expect(tmdb.getPersonPage).not.toHaveBeenCalled();
    expect(bookSagas.statusesBySourceId).toHaveBeenCalledWith("u1", [
      "OL45804W",
      "OL45805W",
    ]);
    expect(result.groups[0].works.map((w) => w.status)).toEqual(["READ", null]);
  });

  it("has no person page for IGDB yet", async () => {
    const { service } = setup(page([]));

    await expect(
      service.getPerson("u1", "igdb", "95185"),
    ).rejects.toMatchObject({ code: ErrorCode.CatalogNoPersonDetails });
  });

  it("adds the viewer's statuses to a studio's page of works, cached per page", async () => {
    const { service, tmdb } = setup(page([]));
    const query = { type: MediaType.MOVIE, order: "known" as const, page: 1 };

    const result = await service.getStudioWorks(
      "u1",
      "tmdb",
      "COMPANY",
      "41077",
      query,
      "fr",
    );
    await service.getStudioWorks("u2", "tmdb", "COMPANY", "41077", query, "fr");
    await service.getStudioWorks(
      "u1",
      "tmdb",
      "COMPANY",
      "41077",
      { ...query, page: 2 },
      "fr",
    );

    expect(result).toMatchObject({ hasMore: true, total: 177 });
    expect(result.items.map((w) => w.status)).toEqual(["COMPLETED", null]);
    expect(tmdb.getStudioWorks).toHaveBeenCalledTimes(2);
  });

  it("gives a studio's best-known titles the viewer's statuses; IGDB has companies but no networks", async () => {
    const { service } = setup(page([]));

    const hbo = await service.getStudio("u1", "tmdb", "NETWORK", "49", "fr");
    const nintendo = await service.getStudio("u1", "igdb", "COMPANY", "70");

    expect(hbo.knownFor.map((w) => w.status)).toEqual(["WATCHING"]);
    expect(nintendo.knownFor.map((w) => w.status)).toEqual(["COMPLETED"]);
    await expect(
      service.getStudio("u1", "igdb", "NETWORK", "21"),
    ).rejects.toMatchObject({ code: ErrorCode.CatalogNoPersonDetails });
  });

  it("pages through a big publisher's games from its cached company, with the viewer's statuses", async () => {
    const { service, igdb } = setup(page([]));
    const query = { role: "PUBLISHED" as const, order: "known" as const };

    const first = await service.getGameCompanyGames("u1", "70", {
      ...query,
      page: 1,
    });
    const last = await service.getGameCompanyGames("u1", "70", {
      ...query,
      page: 92,
    });

    expect(first).toMatchObject({ total: 1822, hasMore: true });
    expect(first.items.map((w) => w.status)).toEqual(["COMPLETED", null]);
    // 91 full pages, then the last two games: nothing after them.
    expect(last).toMatchObject({ total: 1822, hasMore: false });
    expect(igdb.getGamesByIds).toHaveBeenLastCalledWith(
      [7346, 1029],
      "known",
      { offset: 1820, limit: 20 },
      false,
    );
    expect(igdb.getCompanyPage).toHaveBeenCalledTimes(1);
  });

  it("keeps an adult-allowed company list apart from the filtered one", async () => {
    const { service, igdb, ageGate } = setup(page([]));

    await service.getStudio("u1", "igdb", "COMPANY", "70");
    ageGate.allowsAdultContent.mockResolvedValue(true);
    await service.getStudio("u2", "igdb", "COMPANY", "70");

    expect(igdb.getCompanyPage.mock.calls).toEqual([
      ["70", false],
      ["70", true],
    ]);
  });

  it("pages through a franchise's games with the viewer's statuses, from IGDB only", async () => {
    const { service, igdb } = setup(page([]));

    const zelda = await service.getFranchise("u1", "igdb", "596");
    const second = await service.getFranchiseGames("u1", "igdb", "596", {
      order: "newest",
      page: 2,
    });

    expect(zelda.knownFor.map((w) => w.status)).toEqual(["COMPLETED"]);
    // 20 on the first page, then the last two of 22.
    expect(second).toMatchObject({ total: 22, hasMore: false });
    expect(igdb.getGamesByIds).toHaveBeenLastCalledWith(
      [7346, 1029],
      "newest",
      { offset: 20, limit: 20 },
      false,
    );
    expect(igdb.getFranchisePage).toHaveBeenCalledTimes(1);
    await expect(
      service.getFranchise("u1", "tmdb", "596"),
    ).rejects.toMatchObject({ code: ErrorCode.CatalogNoPersonDetails });
  });
});
