import { Logger } from "@nestjs/common";
import { vi, type Mock } from "vitest";
import { mockFetchByUrl } from "../../test-utils/mock-fetch";
import { providerHttp } from "../../test-utils/stubs";
import { MusicBrainzProvider, trackCreditsFrom } from "./musicbrainz.provider";

// Node defines global fetch lazily, which confuses vi.spyOn on restore;
// plain assignment + manual restore is more reliable.
const originalFetch = global.fetch;

function mockFetch(payload: unknown, ok = true): Mock {
  const fn = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: ok ? 200 : 404,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

/** Route responses by a substring of the request URL (query string included). */

/** Returns a different status/payload on each successive call, in order. */
function mockFetchSequence(
  responses: { status: number; payload?: unknown }[],
): Mock {
  let call = 0;
  const fn = vi.fn(() => {
    const { status, payload } = responses[Math.min(call, responses.length - 1)];
    call++;
    return Promise.resolve(
      new Response(JSON.stringify(payload ?? {}), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

function providerWith(contact?: string): MusicBrainzProvider {
  const config = { get: vi.fn().mockReturnValue(contact) };
  const quota = { record: vi.fn() };
  return new MusicBrainzProvider(providerHttp(quota, config));
}

describe("MusicBrainzProvider", () => {
  beforeEach(() => {
    // The provider throttles calls to ~1/s via Date.now(); advance it well
    // past the threshold on every read so tests don't actually sleep.
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 5000));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it("sends an identifying User-Agent and maps search results", async () => {
    const fn = mockFetch({
      "release-groups": [
        {
          id: "rg1",
          title: "Discovery",
          "primary-type": "Album",
          "first-release-date": "2001-03-12",
          "artist-credit": [
            { name: "Daft Punk", artist: { id: "artist1", name: "Daft Punk" } },
          ],
        },
      ],
    });

    const results = await providerWith("me@example.com").search("discovery");

    expect(fn.mock.calls[0][1]).toMatchObject({
      headers: { "User-Agent": "Loomkeep/1.0 (me@example.com)" },
    });
    expect(results).toEqual([
      {
        source: "MUSICBRAINZ",
        sourceId: "rg1",
        title: "Discovery",
        artists: ["Daft Punk"],
        year: 2001,
        coverUrl: "https://coverartarchive.org/release-group/rg1/front-250",
        albumType: "Album",
      },
    ]);
  });

  it("lists albums and EPs first, each group in MusicBrainz's order", async () => {
    mockFetch({
      "release-groups": [
        { id: "single", title: "A", "primary-type": "Single" },
        { id: "album", title: "B", "primary-type": "Album" },
        { id: "untyped", title: "C" },
        { id: "ep", title: "D", "primary-type": "EP" },
        { id: "album2", title: "E", "primary-type": "Album" },
      ],
    });

    const results = await providerWith().search("x");

    expect(results.map((r) => r.sourceId)).toEqual([
      "album",
      "ep",
      "album2",
      "single",
      "untyped",
    ]);
  });

  it("falls back to a generic User-Agent contact when none is configured", async () => {
    const fn = mockFetch({ "release-groups": [] });

    await providerWith(undefined).search("dune");

    expect(fn.mock.calls[0][1]).toMatchObject({
      headers: {
        "User-Agent": "Loomkeep/1.0 (self-hosted, no contact provided)",
      },
    });
  });

  it("maps details including album type, release date, links, listening links, label/catalog and tracks, and the archived covers apart", async () => {
    const fn = mockFetchByUrl([
      [
        "/release-group/rg1?",
        {
          id: "rg1",
          title: "Discovery",
          "primary-type": "Album",
          "first-release-date": "2001-03-12",
          "artist-credit": [
            { name: "Daft Punk", artist: { id: "artist1", name: "Daft Punk" } },
          ],
          genres: [{ name: "house" }, { name: "electronic" }],
          tags: [{ name: "french house" }, { name: "dance" }],
          disambiguation: "2001 release",
          relations: [
            { type: "discogs", url: { resource: "https://discogs.com/1" } },
            {
              type: "wikidata",
              url: { resource: "https://www.wikidata.org/wiki/Q202996" },
            },
            {
              type: "purchase for download",
              url: {
                resource: "https://daftpunk.bandcamp.com/album/discovery",
              },
            },
            // Unmapped relation types are dropped.
            { type: "allmusic", url: { resource: "https://allmusic.com/1" } },
          ],
        },
      ],
      [
        "/release?release-group=rg1",
        {
          releases: [
            {
              id: "release0",
              status: "Promotion",
              relations: [
                {
                  type: "streaming",
                  url: { resource: "https://www.deezer.com/album/302127" },
                },
              ],
            },
            {
              id: "release1",
              status: "Official",
              relations: [
                {
                  type: "free streaming",
                  url: {
                    resource:
                      "https://open.spotify.com/album/2noRn2Aes5aoNVsU6iWThc",
                  },
                },
                {
                  type: "streaming",
                  url: { resource: "https://www.deezer.com/album/999" },
                },
                // Not a listening service.
                {
                  type: "discogs",
                  url: { resource: "https://discogs.com/r1" },
                },
              ],
              "label-info": [
                {
                  label: { name: "Virgin" },
                  "catalog-number": "7243 8496062 6",
                },
              ],
              media: [
                {
                  tracks: [
                    {
                      position: 1,
                      title: "One More Time",
                      length: 320000,
                      recording: { id: "rec-1" },
                    },
                    { position: 2, title: "Aerodynamic", length: 212000 },
                  ],
                },
              ],
            },
          ],
        },
      ],
      [
        "coverartarchive.org/release-group/rg1",
        {
          images: [
            {
              image: "https://coverartarchive.org/rg1/front.jpg",
              types: ["Front"],
            },
            {
              image: "https://coverartarchive.org/rg1/back.jpg",
              types: ["Back"],
            },
          ],
        },
      ],
    ]);

    const details = await providerWith("me@example.com").getDetails("rg1");

    expect(details).toEqual({
      summary: {
        source: "MUSICBRAINZ",
        sourceId: "rg1",
        title: "Discovery",
        artists: ["Daft Punk"],
        year: 2001,
        coverUrl: "https://coverartarchive.org/release-group/rg1/front-250",
        albumType: "Album",
      },
      // MusicBrainz's genres and tags are non-commercial: never kept (MUS-15).
      genres: null,
      albumType: "Album",
      trackCount: 2,
      releaseDate: "2001-03-12T00:00:00.000Z",
      releaseDatePrecision: "day",
      releaseId: "release1",
      artistCredits: [
        { id: "artist1", name: "Daft Punk", sortName: "Daft Punk" },
      ],
      wikidataId: "Q202996",
      externalIds: [{ source: "MUSICBRAINZ", externalId: "rg1" }],
      disambiguation: "2001 release",
      externalLinks: [
        { label: "Discogs", url: "https://discogs.com/1" },
        { label: "Wikidata", url: "https://www.wikidata.org/wiki/Q202996" },
      ],
      listenLinks: [
        {
          service: "SPOTIFY",
          url: "https://open.spotify.com/album/2noRn2Aes5aoNVsU6iWThc",
        },
        { service: "DEEZER", url: "https://www.deezer.com/album/302127" },
        {
          service: "BANDCAMP",
          url: "https://daftpunk.bandcamp.com/album/discovery",
        },
      ],
      label: "Virgin",
      catalogNumber: "7243 8496062 6",
      tracks: [
        {
          position: 1,
          title: "One More Time",
          durationMs: 320000,
          recordingId: "rec-1",
        },
        {
          position: 2,
          title: "Aerodynamic",
          durationMs: 212000,
          recordingId: null,
        },
      ],
      totalDurationMs: 532000,
    });
    // The page itself waits on two MusicBrainz calls, no more.
    expect(fn).toHaveBeenCalledTimes(2);

    await expect(providerWith().extraCoverImages("rg1")).resolves.toEqual([
      { url: "https://coverartarchive.org/rg1/back.jpg", type: "Back" },
    ]);
  });

  it("keeps a page's album id inside its own cover art path", async () => {
    const fn = mockFetch({ images: [] });

    await providerWith().extraCoverImages("../release/r1?x=1");

    expect(fn.mock.calls[0][0]).toBe(
      "https://coverartarchive.org/release-group/..%2Frelease%2Fr1%3Fx%3D1",
    );
  });

  it("numbers a multi-disc album's tracks on from one disc to the next", async () => {
    const disc = (titles: string[]) => ({
      tracks: titles.map((title, i) => ({ position: i + 1, title })),
    });
    mockFetchByUrl([
      ["/release-group/rg1?", { id: "rg1", title: "Double Album" }],
      [
        "/release?release-group=",
        { releases: [{ id: "r1", media: [disc(["A", "B"]), disc(["C"])] }] },
      ],
    ]);

    const details = await providerWith().getDetails("rg1");

    expect(details.tracks.map((t) => [t.position, t.title])).toEqual([
      [1, "A"],
      [2, "B"],
      [3, "C"],
    ]);
  });

  it("accepts a year-only release date and tolerates a release/cover-art-free album", async () => {
    mockFetchByUrl([
      [
        "/release-group/rg1?",
        { id: "rg1", title: "Old Album", "first-release-date": "1977" },
      ],
      ["/release?release-group=", { releases: [] }],
      [
        "coverartarchive.org/release-group/rg1",
        new Response(null, { status: 404 }),
      ],
      ["/release-group?artist=", { "release-groups": [] }],
    ]);

    const details = await providerWith().getDetails("rg1");

    expect(details.releaseDate).toBe("1977-01-01T00:00:00.000Z");
    expect(details.releaseDatePrecision).toBe("year");
    expect(details.tracks).toEqual([]);
    expect(details.trackCount).toBeNull();
    expect(details.totalDurationMs).toBeNull();
    expect(details.label).toBeNull();
    expect(details.catalogNumber).toBeNull();
    expect(details.disambiguation).toBeNull();
    expect(details.externalLinks).toEqual([]);
    await expect(providerWith().extraCoverImages("rg1")).resolves.toEqual([]);
  });

  it("answers no archived cover as null when the archive fails or answers garbage", async () => {
    mockFetchByUrl([
      [
        "coverartarchive.org/release-group/rg1",
        new Response("<html>", { status: 200 }),
      ],
      [
        "coverartarchive.org/release-group/rg2",
        new Response(null, { status: 503 }),
      ],
    ]);

    await expect(providerWith().extraCoverImages("rg1")).resolves.toBeNull();
    await expect(providerWith().extraCoverImages("rg2")).resolves.toBeNull();
  });

  it("flags the details as partial when the editions request fails", async () => {
    const warn = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => {});
    mockFetchByUrl([
      ["/release-group/rg1?", { id: "rg1", title: "Album" }],
      ["/release?release-group=", new Response("{}", { status: 404 })],
      ["coverartarchive.org/release-group/rg1", null],
      ["/release-group?artist=", { "release-groups": [] }],
    ]);

    const details = await providerWith().getDetails("rg1");

    expect(details.partial).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("rg1"));
  });

  it("throws when MusicBrainz returns an error status for an id", async () => {
    mockFetch({ error: "Not Found" }, false);
    await expect(providerWith().getDetails("missing")).rejects.toThrow(
      "Album not found on MusicBrainz",
    );
  });

  it("retries a 503 rate limit and succeeds once it frees up", async () => {
    const fn = mockFetchSequence([
      { status: 503 },
      { status: 200, payload: { "release-groups": [] } },
    ]);

    const result = await providerWith().search("dune");

    expect(fn).toHaveBeenCalledTimes(2);
    expect(result).toEqual([]);
  });

  it("gives up after exhausting retries on repeated 503s", async () => {
    const fn = mockFetchSequence([{ status: 503 }]);

    await expect(providerWith().search("dune")).rejects.toThrow(
      "MusicBrainz request failed with status 503",
    );
    // 3 attempts total (1 initial + 2 retries), not an unbounded loop.
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe("MusicBrainzProvider.getArtist (no local catalog)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reads the artist and their release groups from the live API", async () => {
    const fn = mockFetchByUrl([
      [
        "/artist/dp?",
        {
          id: "dp",
          name: "Daft Punk",
          type: "Group",
          "life-span": { begin: "1993", end: "2021-02-22" },
          relations: [
            {
              type: "wikidata",
              url: { resource: "https://www.wikidata.org/wiki/Q185828" },
            },
          ],
        },
      ],
      [
        "/release-group?artist=dp",
        {
          "release-groups": [
            {
              id: "rg1",
              title: "Alive 1997",
              "primary-type": "Album",
              "secondary-types": ["Live"],
              "first-release-date": "2001-10-01",
            },
          ],
        },
      ],
    ]);

    const artist = await providerWith().getArtist("dp");

    // Bootlegs left out, as on the MusicBrainz website.
    expect(String(fn.mock.calls[1][0])).toContain(
      "release-group-status=website-default",
    );

    expect(artist).toMatchObject({
      name: "Daft Punk",
      type: "Group",
      begin: "1993",
      end: "2021-02-22",
      wikidataId: "Q185828",
      releaseGroups: [
        {
          summary: { sourceId: "rg1", title: "Alive 1997", albumType: "Album" },
          secondaryTypes: ["Live"],
          firstReleaseDate: "2001-10-01",
          releaseCount: null,
        },
      ],
    });
  });
});

describe("MusicBrainzProvider.searchArtists (no local catalog)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("keeps the API's relevance score, as it counts no release", async () => {
    mockFetchByUrl([
      [
        "/artist?query=",
        { artists: [{ id: "dp", name: "Daft Punk", score: 100 }] },
      ],
    ]);

    expect(await providerWith().searchArtists("daft punk")).toEqual([
      {
        id: "dp",
        name: "Daft Punk",
        releaseGroupCount: null,
        score: 100,
        topReleaseGroup: null,
      },
    ]);
  });
});

describe("MusicBrainzProvider.findByBarcode (MUS-70)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("finds the album of a disc's barcode, with the physical edition's format", async () => {
    const fn = mockFetchByUrl([
      [
        "/release?query=barcode",
        {
          releases: [
            {
              id: "digital",
              "release-group": { id: "rg-discovery" },
              media: [{ format: "Digital Media" }],
            },
            {
              id: "vinyl",
              "release-group": { id: "rg-discovery" },
              media: [{ format: '12" Vinyl' }, { format: '12" Vinyl' }],
            },
          ],
        },
      ],
    ]);

    await expect(providerWith().findByBarcode("724384960650")).resolves.toEqual(
      { releaseGroupId: "rg-discovery", format: "VINYL" },
    );
    expect(String(fn.mock.calls[0][0])).toContain("barcode%3A724384960650");
  });

  it("finds nothing for a barcode no edition carries", async () => {
    mockFetchByUrl([["/release?query=barcode", { releases: [] }]]);

    await expect(
      providerWith().findByBarcode("0000000000000"),
    ).resolves.toBeNull();
  });
});

describe("MusicBrainzProvider.findByBarcode — media", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("finds a disc among an edition's media, whatever comes first", async () => {
    mockFetchByUrl([
      [
        "/release?query=barcode",
        {
          releases: [
            {
              "release-group": { id: "rg" },
              media: [{ format: "Digital Media" }, { format: "CD" }],
            },
          ],
        },
      ],
    ]);

    await expect(providerWith().findByBarcode("724384960650")).resolves.toEqual(
      {
        releaseGroupId: "rg",
        format: "CD",
      },
    );
  });

  it("still finds the album of an edition listed without its media, format unknown", async () => {
    mockFetchByUrl([
      [
        "/release?query=barcode",
        { releases: [{ "release-group": { id: "rg" } }] },
      ],
    ]);

    await expect(providerWith().findByBarcode("724384960650")).resolves.toEqual(
      {
        releaseGroupId: "rg",
        format: null,
      },
    );
  });
});

describe("MusicBrainzProvider.findByBarcode — editions without a format", () => {
  it.each([
    ['7" Vinyl', "VINYL"],
    ["8cm CD", "CD"],
    ["SHM-CD", "CD"],
    ["HDCD", "CD"],
    ["VCD", null],
    ["Cassette", "CASSETTE"],
    ["MiniDisc", null],
  ])("reads a %s edition as the ownership format %s", async (raw, code) => {
    mockFetchByUrl([
      [
        "/release?query=barcode",
        {
          releases: [
            {
              id: "disc",
              "release-group": { id: "rg" },
              media: [{ format: raw }],
            },
          ],
        },
      ],
    ]);

    await expect(providerWith().findByBarcode("724384960650")).resolves.toEqual(
      { releaseGroupId: "rg", format: code },
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("prefers an edition of unknown format to a digital one", async () => {
    mockFetchByUrl([
      [
        "/release?query=barcode",
        {
          releases: [
            {
              id: "digital",
              "release-group": { id: "rg-digital" },
              media: [{ format: "Digital Media" }],
            },
            {
              id: "unknown",
              "release-group": { id: "rg-disc" },
              media: [{}],
            },
          ],
        },
      ],
    ]);

    await expect(providerWith().findByBarcode("724384960650")).resolves.toEqual(
      { releaseGroupId: "rg-disc", format: null },
    );
  });
});

describe("trackCreditsFrom (MUS-41)", () => {
  const artist = (id: string) => ({ id, name: `Artist ${id}` });
  const ref = (id: string) => ({
    source: "musicbrainz",
    id,
    name: `Artist ${id}`,
  });

  it("merges one role and instrument across artists, roles in display order", () => {
    expect(
      trackCreditsFrom([
        { type: "mix", "target-type": "artist", artist: artist("m") },
        {
          type: "instrument",
          "target-type": "artist",
          attributes: ["guitar"],
          artist: artist("a"),
        },
        {
          type: "instrument",
          "target-type": "artist",
          attributes: ["guitar"],
          artist: artist("b"),
        },
        { type: "producer", "target-type": "artist", artist: artist("p") },
      ]),
    ).toEqual([
      { role: "PRODUCER", detail: null, artists: [ref("p")] },
      { role: "INSTRUMENT", detail: "guitar", artists: [ref("a"), ref("b")] },
      { role: "MIX", detail: null, artists: [ref("m")] },
    ]);
  });

  it("gives each instrument its own credit and drops qualifiers", () => {
    expect(
      trackCreditsFrom([
        {
          type: "instrument",
          "target-type": "artist",
          attributes: ["guitar", "keyboard", "solo"],
          artist: artist("a"),
        },
        {
          type: "vocal",
          "target-type": "artist",
          attributes: ["lead vocals", "guest"],
          artist: artist("v"),
        },
      ]),
    ).toEqual([
      { role: "VOCALS", detail: "lead vocals", artists: [ref("v")] },
      { role: "INSTRUMENT", detail: "guitar", artists: [ref("a")] },
      { role: "INSTRUMENT", detail: "keyboard", artists: [ref("a")] },
    ]);
  });

  it("tells a co-producer apart and keeps an engineer's attributes out", () => {
    expect(
      trackCreditsFrom([
        {
          type: "producer",
          "target-type": "artist",
          attributes: ["co"],
          artist: artist("c"),
        },
        {
          type: "recording",
          "target-type": "artist",
          attributes: ["spoken vocals"],
          artist: artist("r"),
        },
      ]),
    ).toEqual([
      { role: "CO_PRODUCER", detail: null, artists: [ref("c")] },
      { role: "RECORDING", detail: null, artists: [ref("r")] },
    ]);
  });

  it("leaves out unknown roles and relationships to anything but an artist", () => {
    expect(
      trackCreditsFrom([
        { type: "art direction", "target-type": "artist", artist: artist("x") },
        { type: "producer", "target-type": "label" },
        { type: "free streaming", url: { resource: "https://a.example" } },
      ]),
    ).toEqual([]);
  });
});

describe("MusicBrainzProvider.trackCredits", () => {
  beforeEach(() => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 5000));
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("reads the edition's recordings, keeping only tracks that credit someone", async () => {
    const fn = mockFetch({
      id: "rel-1",
      media: [
        {
          tracks: [
            {
              position: 1,
              title: "Credited",
              recording: {
                id: "rec-1",
                relations: [
                  {
                    type: "producer",
                    "target-type": "artist",
                    artist: { id: "p", name: "Producer" },
                  },
                ],
              },
            },
            { position: 2, title: "Bare", recording: { id: "rec-2" } },
          ],
        },
      ],
    });

    await expect(providerWith().trackCredits("rel-1")).resolves.toEqual([
      {
        recordingId: "rec-1",
        credits: [
          {
            role: "PRODUCER",
            detail: null,
            artists: [{ source: "musicbrainz", id: "p", name: "Producer" }],
          },
        ],
      },
    ]);
    const url = String(fn.mock.calls[0][0]);
    expect(url).toContain("/release/rel-1?");
    expect(url).toContain("recording-level-rels");
  });
});

describe("MusicBrainzProvider.studioAlbums (no local catalog)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("pages through an artist's albums, keeping the plain ones oldest first", async () => {
    const rg = (id: string, date: string, secondary: string[] = []) => ({
      id,
      title: id,
      "primary-type": "Album",
      "secondary-types": secondary,
      "first-release-date": date,
    });
    const fn = mockFetchByUrl([
      [
        "offset=100",
        { "release-group-count": 101, "release-groups": [rg("late", "2013")] },
      ],
      [
        "offset=0",
        {
          "release-group-count": 101,
          "release-groups": [
            rg("mid", "2001"),
            rg("early", "1997"),
            ...Array.from({ length: 98 }, (_, i) =>
              rg(`live-${i}`, "1997", ["Live"]),
            ),
          ],
        },
      ],
    ]);

    const albums = await providerWith().studioAlbums("dp");

    expect(albums.map((a) => a.sourceId)).toEqual(["early", "mid", "late"]);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(String(fn.mock.calls[0][0])).toContain("type=album");
  });
});

describe("MusicBrainzProvider.studioAlbums — partial answers", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  const page = (ids: string[], count?: number) => ({
    ...(count === undefined ? {} : { "release-group-count": count }),
    "release-groups": ids.map((id, i) => ({
      id,
      title: id,
      "primary-type": "Album",
      "secondary-types": [],
      "first-release-date": String(1990 + i),
    })),
  });
  const hundred = (prefix: string) =>
    Array.from({ length: 100 }, (_, i) => `${prefix}${i}`);

  it("keeps reading full pages when the total is missing", async () => {
    const fn = mockFetchByUrl([
      ["offset=100", page(["last"])],
      ["offset=0", page(hundred("a"))],
    ]);

    const albums = await providerWith().studioAlbums("dp");

    expect(albums).toHaveLength(101);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("keeps the pages already read when a later one fails", async () => {
    global.fetch = vi.fn((url: string | URL | Request) =>
      String(url).includes("offset=0")
        ? Promise.resolve(
            new Response(JSON.stringify(page(hundred("a"), 150)), {
              status: 200,
            }),
          )
        : Promise.resolve(new Response("", { status: 404 })),
    ) as unknown as typeof fetch;

    expect(await providerWith().studioAlbums("dp")).toHaveLength(100);
  });
});
