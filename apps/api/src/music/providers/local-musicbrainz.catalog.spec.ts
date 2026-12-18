import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeConfig } from "../../test-utils/stubs";
import { LocalMusicBrainzCatalog } from "./local-musicbrainz.catalog";

const pg = vi.hoisted(() => ({
  options: [] as { connectionString?: string }[],
  query: vi.fn(),
}));

vi.mock("pg", () => ({
  Pool: class {
    constructor(options: { connectionString?: string }) {
      pg.options.push(options);
    }

    query = pg.query;
    on() {}
    end() {}
  },
}));

const DISCOVERY = "48117b90-a16e-34ca-a514-19c702df1158";
const DAFT_PUNK = "056e4f3e-d505-4dad-8ec1-d04f521cbb56";

const discovery = {
  id: 7,
  gid: DISCOVERY,
  name: "Discovery",
  artists: ["Daft Punk"],
  type: "Album",
  comment: "",
  credits: [{ id: DAFT_PUNK, name: "Daft Punk", sortName: "Daft Punk" }],
  first_release_year: 2001,
  first_release_month: 2,
  first_release_day: null,
};

function makeCatalog(env: Record<string, string> = {}) {
  return new LocalMusicBrainzCatalog(
    makeConfig({
      DATABASE_URL: "postgresql://lk:pw@db:5432/loomkeep?schema=public",
      ...env,
    }),
  );
}

beforeEach(() => {
  pg.options.length = 0;
  pg.query.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("LocalMusicBrainzCatalog", () => {
  it("connects to the musicbrainz database next to loomkeep, unless told otherwise", () => {
    makeCatalog();
    makeCatalog({ MUSICBRAINZ_DATABASE_URL: "postgresql://mb@elsewhere/mb" });

    expect(pg.options.map((o) => o.connectionString)).toEqual([
      "postgresql://lk:pw@db:5432/musicbrainz",
      "postgresql://mb@elsewhere/mb",
    ]);
  });

  it("is ready only once an import finished, and asks again a minute later", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-16T12:00:00Z") });
    const catalog = makeCatalog();
    pg.query.mockResolvedValueOnce({ rows: [{ status: "importing" }] });
    pg.query.mockResolvedValueOnce({ rows: [{ status: "ready" }] });

    expect(await catalog.isReady()).toBe(false);
    expect(await catalog.isReady()).toBe(false);
    vi.advanceTimersByTime(61_000);
    expect(await catalog.isReady()).toBe(true);
    expect(pg.query).toHaveBeenCalledTimes(2);
  });

  it("is not ready on an instance without the database", async () => {
    pg.query.mockRejectedValue(
      new Error('database "musicbrainz" does not exist'),
    );

    expect(await makeCatalog().isReady()).toBe(false);
  });

  it("answers an album as the API would, its first release month kept", async () => {
    pg.query
      .mockResolvedValueOnce({ rows: [discovery] })
      .mockResolvedValueOnce({
        rows: [
          { type: "wikidata", url: "https://www.wikidata.org/wiki/Q1901313" },
          { type: "discogs", url: "https://www.discogs.com/master/2210" },
        ],
      });

    const core = await makeCatalog().getCore(DISCOVERY);

    expect(core).toMatchObject({
      summary: {
        sourceId: DISCOVERY,
        title: "Discovery",
        artists: ["Daft Punk"],
        year: 2001,
        albumType: "Album",
      },
      genres: null,
      releaseDatePrecision: "month",
      primaryArtistId: DAFT_PUNK,
      artistCredits: [
        { id: DAFT_PUNK, name: "Daft Punk", sortName: "Daft Punk" },
      ],
      wikidataId: "Q1901313",
      externalLinks: [
        { label: "Wikidata", url: "https://www.wikidata.org/wiki/Q1901313" },
        { label: "Discogs", url: "https://www.discogs.com/master/2210" },
      ],
    });
    expect(core?.releaseDate?.slice(0, 7)).toBe("2001-02");
  });

  it("knows no album for an id that isn't a MusicBrainz id, without asking", async () => {
    expect(await makeCatalog().getCore("not-an-mbid")).toBeNull();
    expect(pg.query).not.toHaveBeenCalled();
  });

  it("lists albums and EPs before singles, as the API search does", async () => {
    pg.query.mockResolvedValueOnce({
      rows: [
        { ...discovery, gid: "single", name: "One More Time", type: "Single" },
        discovery,
      ],
    });

    const found = await makeCatalog().search("daft punk");

    expect(found.map((album) => album.title)).toEqual([
      "Discovery",
      "One More Time",
    ]);
  });
});

describe("LocalMusicBrainzCatalog.getArtist", () => {
  it("reads an artist, their dates and Wikidata item, and their release groups", async () => {
    pg.query
      .mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            gid: DAFT_PUNK,
            name: "Daft Punk",
            type: "Group",
            begin_date_year: 1993,
            begin_date_month: null,
            begin_date_day: null,
            end_date_year: 2021,
            end_date_month: 2,
            end_date_day: 22,
            wikidata: "https://www.wikidata.org/wiki/Q185828",
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ ...discovery, release_count: 25, secondary_types: null }],
      });

    const artist = await makeCatalog().getArtist(DAFT_PUNK);

    expect(artist).toMatchObject({
      name: "Daft Punk",
      type: "Group",
      begin: "1993",
      end: "2021-02-22",
      wikidataId: "Q185828",
      releaseGroups: [
        {
          summary: { title: "Discovery" },
          secondaryTypes: [],
          firstReleaseDate: "2001-02",
          releaseCount: 25,
        },
      ],
    });
  });

  it("knows no artist for an id that isn't a MusicBrainz id, without asking", async () => {
    expect(await makeCatalog().getArtist("nope")).toBeNull();
    expect(pg.query).not.toHaveBeenCalled();
  });
});

describe("LocalMusicBrainzCatalog.searchArtists", () => {
  it("gives each artist's release count and best known release group", async () => {
    pg.query.mockResolvedValueOnce({
      rows: [
        {
          gid: DAFT_PUNK,
          name: "Daft Punk",
          release_group_count: 120,
          top: "Discovery",
        },
      ],
    });

    expect(await makeCatalog().searchArtists("daft punk")).toEqual([
      {
        id: DAFT_PUNK,
        name: "Daft Punk",
        releaseGroupCount: 120,
        score: null,
        topReleaseGroup: "Discovery",
      },
    ]);
  });
});

describe("LocalMusicBrainzCatalog.studioAlbumsOf", () => {
  it("groups studio albums by artist, in the order the query gives", async () => {
    pg.query.mockResolvedValueOnce({
      rows: [
        { ...discovery, gid: "homework", name: "Homework", artist: DAFT_PUNK },
        { ...discovery, artist: DAFT_PUNK },
      ],
    });

    const albums = await makeCatalog().studioAlbumsOf([DAFT_PUNK, "nope"]);

    expect(albums.get(DAFT_PUNK)?.map((a) => a.title)).toEqual([
      "Homework",
      "Discovery",
    ]);
    expect(pg.query.mock.calls[0][1]).toEqual([[DAFT_PUNK]]);
  });

  it("asks nothing without a valid artist id", async () => {
    expect((await makeCatalog().studioAlbumsOf(["nope"])).size).toBe(0);
    expect(pg.query).not.toHaveBeenCalled();
  });
});

describe("LocalMusicBrainzCatalog.studioAlbumsOf — a bounded answer", () => {
  it("caps each artist's studio albums, however prolific", async () => {
    pg.query.mockResolvedValueOnce({ rows: [] });

    await makeCatalog().studioAlbumsOf([DAFT_PUNK]);

    expect(String(pg.query.mock.calls[0][0])).toMatch(
      /row_number\(\) OVER \(PARTITION BY artist[\s\S]*<= 200/,
    );
  });
});

describe("LocalMusicBrainzCatalog.studioAlbumsOf — one row per album", () => {
  it("lists an album once when its credit names the artist twice", async () => {
    pg.query.mockResolvedValueOnce({
      rows: [
        { ...discovery, artist: DAFT_PUNK },
        { ...discovery, artist: DAFT_PUNK },
      ],
    });

    const albums = await makeCatalog().studioAlbumsOf([DAFT_PUNK]);

    expect(albums.get(DAFT_PUNK)).toHaveLength(1);
    // An artist named twice in a credit is one album, ranked once.
    expect(String(pg.query.mock.calls[0][0])).toContain("SELECT DISTINCT");
  });
});

describe("LocalMusicBrainzCatalog.studioAlbumsOf — ranks before reading", () => {
  it("reads the album columns only for the albums kept", async () => {
    pg.query.mockResolvedValueOnce({ rows: [] });

    await makeCatalog().studioAlbumsOf([DAFT_PUNK]);

    const sql = String(pg.query.mock.calls[0][0]);
    const ranking = sql.slice(sql.indexOf("FROM ("), sql.indexOf(") albums"));
    expect(ranking).toContain("row_number()");
    expect(ranking).not.toContain("array_agg");
  });
});
