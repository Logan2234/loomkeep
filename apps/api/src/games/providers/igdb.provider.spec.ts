import { ConfigService } from "@nestjs/config";
import { vi, type Mock } from "vitest";
import { mockFetchByUrl as routedFetch } from "../../test-utils/mock-fetch";
import { providerHttp } from "../../test-utils/stubs";
import { addonTitle } from "./igdb.mapper";
import { IgdbProvider } from "./igdb.provider";

// Node defines global fetch lazily, which confuses vi.spyOn on restore;
// plain assignment + manual restore is more reliable.
const originalFetch = global.fetch;

// Every details call also asks /game_time_to_beats; a test that doesn't
// care about it gets "no submissions" rather than an unexpected-call error.
function mockFetchByUrl(routes: Record<string, unknown>): Mock {
  return routedFetch({ "/game_time_to_beats": [], ...routes });
}

const TOKEN_RESPONSE = { access_token: "app-token", expires_in: 3600 };

describe("IgdbProvider", () => {
  let provider: IgdbProvider;

  beforeEach(() => {
    // The provider throttles calls to stay under IGDB's 4 req/s cap via
    // Date.now(); advance it well past the threshold on every read so tests
    // don't actually sleep.
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 5000));

    const config = { getOrThrow: vi.fn().mockReturnValue("test-credential") };
    const quota = { record: vi.fn() };
    provider = new IgdbProvider(
      config as unknown as ConfigService,
      providerHttp(quota),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe("retries", () => {
    function fetchSequence(gamesStatuses: number[]) {
      const tokens: string[] = [];
      const auths: string[] = [];
      let n = 0;
      global.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (String(url).includes("id.twitch.tv")) {
          tokens.push("t");
          return new Response(
            JSON.stringify({
              access_token: `token-${tokens.length}`,
              expires_in: 3600,
            }),
            { status: 200 },
          );
        }

        auths.push((init?.headers as Record<string, string>).Authorization);
        const status = gamesStatuses[Math.min(n++, gamesStatuses.length - 1)];
        return new Response(status === 200 ? "[]" : "{}", { status });
      }) as unknown as typeof fetch;
      return { tokens, auths };
    }

    it("goes back through the throttle before every retry", async () => {
      fetchSequence([429, 200]);
      const wait = vi.spyOn(
        (
          provider as unknown as {
            client: { throttle: { wait: () => Promise<void> } };
          }
        ).client.throttle,
        "wait",
      );

      await provider.popularCovers();

      expect(wait).toHaveBeenCalledTimes(2);
    });

    it("drops a token Twitch revoked early and retries with a new one", async () => {
      const { tokens, auths } = fetchSequence([401, 200]);

      await expect(provider.popularCovers()).resolves.toEqual([]);

      expect(tokens).toHaveLength(2);
      expect(auths).toEqual(["Bearer token-1", "Bearer token-2"]);
    });
  });

  it("maps search results to canonical summaries", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          // 2013-09-17 UTC.
          first_release_date: 1379376000,
          cover: { image_id: "co1r7f" },
        },
        // No cover / no date → nulls. Theme 42 (Erotic) → isAdult.
        { id: 7331, name: "Untitled", themes: [1, 42] },
      ],
    });

    const results = await provider.search("gta");

    expect(results).toEqual([
      {
        source: "IGDB",
        sourceId: "1020",
        title: "Grand Theft Auto V",
        year: 2013,
        coverUrl:
          "https://images.igdb.com/igdb/image/upload/t_cover_big/co1r7f.jpg",
        isAdult: false,
        kind: null,
        via: [],
      },
      {
        source: "IGDB",
        sourceId: "7331",
        title: "Untitled",
        year: null,
        coverUrl: null,
        isAdult: true,
        kind: null,
        via: [],
      },
    ]);
  });

  it('resolves a studio:"…" query to games by that company', async () => {
    const fetchMock = mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/companies": [{ id: 70 }, { id: 71 }],
      "/games": [{ id: 900, name: "Horizon Zero Dawn" }],
    });

    const results = await provider.search('studio:"Guerrilla"');

    expect(results).toEqual([
      {
        source: "IGDB",
        sourceId: "900",
        title: "Horizon Zero Dawn",
        year: null,
        coverUrl: null,
        isAdult: false,
        kind: null,
        via: [],
      },
    ]);
    const gamesCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/games"),
    );
    expect(gamesCall?.[1]?.body).toContain(
      "involved_companies.company = (70,71)",
    );
    // /companies doesn't support IGDB's `search` keyword (confirmed against
    // the live API — it silently returns [] rather than erroring); the name
    // must be resolved via a `where … ~ *"…"*` fuzzy-contains filter.
    const companiesCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/companies"),
    );
    expect(companiesCall?.[1]?.body).toContain('where name ~ *"Guerrilla"*');
  });

  it('resolves a franchise:"…" query to games in that franchise', async () => {
    const fetchMock = mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/franchises": [{ id: 596 }],
      "/games": [{ id: 7346, name: "The Legend of Zelda: Breath of the Wild" }],
    });

    const results = await provider.search('franchise:"Zelda"');

    expect(results).toEqual([
      {
        source: "IGDB",
        sourceId: "7346",
        title: "The Legend of Zelda: Breath of the Wild",
        year: null,
        coverUrl: null,
        isAdult: false,
        kind: null,
        via: [],
      },
    ]);
    const gamesCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/games"),
    );
    expect(gamesCall?.[1]?.body).toContain("franchises = (596)");
  });

  it("returns no results when the studio/franchise name matches nothing", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/companies": [],
    });

    const results = await provider.search('studio:"Nonexistent Studio Inc"');

    expect(results).toEqual([]);
  });

  it("maps details, deriving artwork url, genres and platforms", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          summary: "An open-world crime epic.",
          first_release_date: 1379376000,
          cover: { image_id: "co1r7f" },
          artworks: [{ image_id: "ar1" }],
          genres: [{ name: "Shooter" }, { name: "Adventure" }],
          platforms: [{ name: "PC (Microsoft Windows)" }, { name: "PS4" }],
          websites: [
            { url: "https://twitter.com/rockstargames", category: 5 },
            { url: "https://www.rockstargames.com/V/", category: 1 },
            {
              url: "https://store.epicgames.com/p/grand-theft-auto-v",
              type: 16,
            },
            {
              url: "https://store.steampowered.com/app/271590",
              category: 13,
            },
          ],
          external_games: [
            { url: "https://store.playstation.com/en-us/concept/10000176" },
            {},
          ],
          language_supports: [
            {
              language: { locale: "fr-FR" },
              language_support_type: { name: "Interface" },
            },
            {
              language: { locale: "fr-FR" },
              language_support_type: { name: "Audio" },
            },
            {
              language: { locale: "ja-JP" },
              language_support_type: { name: "Subtitles" },
            },
            { language_support_type: { name: "Audio" } },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details).toEqual({
      summary: {
        source: "IGDB",
        sourceId: "1020",
        title: "Grand Theft Auto V",
        year: 2013,
        coverUrl:
          "https://images.igdb.com/igdb/image/upload/t_cover_big/co1r7f.jpg",
        isAdult: false,
      },
      overview: "An open-world crime epic.",
      backdropUrl: "https://images.igdb.com/igdb/image/upload/t_1080p/ar1.jpg",
      screenshots: [],
      genres: ["Shooter", "Adventure"],
      platforms: ["PC (Microsoft Windows)", "PS4"],
      releaseDate: "2013-09-17T00:00:00.000Z",
      releaseDatePrecision: null,
      website: "https://www.rockstargames.com/V/",
      stores: [
        { store: "STEAM", url: "https://store.steampowered.com/app/271590" },
        {
          store: "EPIC",
          url: "https://store.epicgames.com/p/grand-theft-auto-v",
        },
        {
          store: "PLAYSTATION",
          url: "https://store.playstation.com/en-us/concept/10000176",
        },
      ],
      languages: [
        { locale: "fr-FR", interface: true, subtitles: false, audio: true },
        { locale: "ja-JP", interface: false, subtitles: true, audio: false },
      ],
      similarGames: [],
      developers: [],
      publishers: [],
      developerRefs: [],
      publisherRefs: [],
      gameModes: [],
      playerPerspectives: [],
      addons: [],
      otherVersions: [],
      franchises: [],
      ratings: [],
      externalIds: [{ source: "IGDB", externalId: "1020" }],
      storyline: null,
      trailerVideoId: null,
      ageRatingImageUrls: [],
      multiplayerModes: [],
      timeToBeat: null,
    });
  });

  // IGDB stamps a vague date at its period's end: "2028" is December 31st.
  const stamp = (iso: string) => Date.parse(iso) / 1000;

  it("dates a release to the first day of its period, with its precision", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1,
          name: "Kingdom Hearts IV",
          first_release_date: stamp("2027-12-31"),
          release_dates: [{ date: stamp("2027-12-31"), date_format: 6 }],
        },
      ],
    });

    const details = await provider.getDetails("1");

    expect(details).toMatchObject({
      releaseDate: "2027-10-01T00:00:00.000Z",
      releaseDatePrecision: "QUARTER",
    });
  });

  it("keeps the earliest real date over a vaguer one that ends later", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 2,
          name: "Gears of War: E-Day",
          release_dates: [
            { date: stamp("2026-12-31"), date_format: 2 },
            { date: stamp("2026-10-06"), date_format: 0 },
            { date: stamp("2026-11-01"), date_format: 1 },
          ],
        },
      ],
    });

    const details = await provider.getDetails("2");

    expect(details).toMatchObject({
      releaseDate: "2026-10-06T00:00:00.000Z",
      releaseDatePrecision: "DAY",
    });
  });

  it("marks a game announced without any date as TBD", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 3,
          name: "Mass Effect: Corsair",
          release_dates: [{ date_format: 7 }],
        },
      ],
    });

    const details = await provider.getDetails("3");

    expect(details).toMatchObject({
      releaseDate: null,
      releaseDatePrecision: "TBD",
    });
  });

  it("maps IGDB's times to beat from seconds to minutes", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/game_time_to_beats": [
        {
          game_id: 1020,
          hastily: 93_600,
          normally: 147_600,
          completely: 0,
          count: 152,
        },
      ],
      "/games": [{ id: 1020, name: "Hollow Knight", slug: "hollow-knight" }],
    });

    const details = await provider.getDetails("1020");

    expect(details.timeToBeat).toEqual({
      hastilyMin: 1560,
      normallyMin: 2460,
      // IGDB's 0 means no data, not a zero-minute game.
      completelyMin: null,
      submissions: 152,
    });
  });

  it("shows no time to beat under three player submissions", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/game_time_to_beats": [{ game_id: 1020, normally: 36_000, count: 2 }],
      "/games": [{ id: 1020, name: "Obscure Game" }],
    });

    const details = await provider.getDetails("1020");

    expect(details.timeToBeat).toBeNull();
  });

  it("fetches a batch's times to beat in one query and matches them by game", async () => {
    const fn = mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/game_time_to_beats": [{ game_id: 2, normally: 3_600, count: 10 }],
      "/games": [
        { id: 1, name: "One" },
        { id: 2, name: "Two" },
      ],
    });

    const details = await provider.getDetailsByIds(["1", "2"]);

    expect(details.map((d) => d.timeToBeat?.normallyMin ?? null)).toEqual([
      null,
      60,
    ]);
    const ttbCalls = fn.mock.calls.filter(([url]) =>
      String(url).includes("/game_time_to_beats"),
    );
    expect(ttbCalls).toHaveLength(1);
    expect(String((ttbCalls[0][1] as RequestInit).body)).toContain(
      "where game_id = (1,2)",
    );
  });

  it("asks a batch only for the fields a stored game keeps", async () => {
    const fn = mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/game_time_to_beats": [],
      "/games": [{ id: 1, name: "One" }],
    });

    await provider.getDetailsByIds(["1"]);

    const [gamesCall] = fn.mock.calls.filter(([url]) =>
      String(url).endsWith("/games"),
    );
    const body = String((gamesCall[1] as RequestInit).body);
    expect(body).toContain("artworks.image_id");
    expect(body).not.toContain("similar_games");
    expect(body).not.toContain("franchises");
  });

  it("maps rating and aggregated_rating to IGDB/Critiques percentages", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          rating: 87.3,
          aggregated_rating: 96.7,
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.ratings).toEqual([
      { source: "IGDB", score: "87%" },
      { source: "Critiques", score: "97%" },
    ]);
  });

  it("omits ratings IGDB doesn't report", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [{ id: 1020, name: "Grand Theft Auto V", rating: 80 }],
    });

    const details = await provider.getDetails("1020");

    expect(details.ratings).toEqual([{ source: "IGDB", score: "80%" }]);
  });

  it("appends vote counts to ratings when IGDB reports them", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          rating: 87.3,
          rating_count: 1284,
          aggregated_rating: 96.7,
          aggregated_rating_count: 12,
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.ratings).toEqual([
      { source: "IGDB", score: "87% (1284)", url: undefined },
      { source: "Critiques", score: "97% (12)", url: undefined },
    ]);
  });

  it("links ratings to the IGDB game page when a slug is known", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          slug: "grand-theft-auto-v",
          rating: 87.3,
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.ratings).toEqual([
      {
        source: "IGDB",
        score: "87%",
        url: "https://www.igdb.com/games/grand-theft-auto-v",
      },
    ]);
  });

  it("picks the video whose name mentions trailer, else the first video", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          videos: [
            { video_id: "teaser1", name: "Teaser" },
            { video_id: "trailer1", name: "Official Trailer" },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.trailerVideoId).toBe("trailer1");
  });

  it("falls back to the first video when none is named trailer", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          videos: [{ video_id: "teaser1", name: "Teaser" }],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.trailerVideoId).toBe("teaser1");
  });

  it("normalises age rating badge urls and dedupes them", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          age_ratings: [
            { rating_cover_url: "//images.igdb.com/esrb.png" },
            { rating_cover_url: "//images.igdb.com/esrb.png" },
            { rating_cover_url: "//images.igdb.com/pegi.png" },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.ageRatingImageUrls).toEqual([
      "https://images.igdb.com/esrb.png",
      "https://images.igdb.com/pegi.png",
    ]);
  });

  it("derives multiplayer mode labels, OR-combined across platform entries", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          multiplayer_modes: [
            { onlinecoop: true, splitscreen: false },
            { splitscreen: true },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.multiplayerModes).toEqual(["Online co-op", "Split screen"]);
  });

  it("maps storyline and the first franchise's name", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          storyline: "Three criminals plan the ultimate heist.",
          franchises: [{ id: 6, name: "GTA", games: [] }],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.storyline).toBe("Three criminals plan the ultimate heist.");
    expect(details.franchises.map((f) => f.name)).toEqual(["GTA"]);
  });

  it("maps screenshots to urls, capped at 12", async () => {
    const screenshots = Array.from({ length: 14 }, (_, i) => ({
      image_id: `sc${i}`,
    }));
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [{ id: 1020, name: "Grand Theft Auto V", screenshots }],
    });

    const details = await provider.getDetails("1020");

    expect(details.screenshots).toHaveLength(12);
    expect(details.screenshots[0]).toBe(
      "https://images.igdb.com/igdb/image/upload/t_1080p/sc0.jpg",
    );
  });

  it("maps similar games to summaries, capped at 10", async () => {
    const similar = Array.from({ length: 12 }, (_, i) => ({
      id: 2000 + i,
      name: `Similar ${i}`,
    }));
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        { id: 1020, name: "Grand Theft Auto V", similar_games: similar },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.similarGames).toHaveLength(10);
    expect(details.similarGames[0]).toEqual({
      source: "IGDB",
      sourceId: "2000",
      title: "Similar 0",
      year: null,
      coverUrl: null,
      isAdult: false,
    });
  });

  it("maps involved companies to developers/publishers, deduped", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          involved_companies: [
            { company: { id: 10, name: "Rockstar North" }, developer: true },
            { company: { id: 20, name: "Rockstar Games" }, publisher: true },
            // Same publisher listed twice (e.g. two regional editions) → deduped.
            { company: { id: 20, name: "Rockstar Games" }, publisher: true },
            // Neither role set → excluded from both lists.
            { company: { id: 30, name: "Some Middleware Vendor" } },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.developers).toEqual(["Rockstar North"]);
    expect(details.publishers).toEqual(["Rockstar Games"]);
    expect(details.developerRefs).toEqual([
      { source: "igdb", id: "10", name: "Rockstar North" },
    ]);
    expect(details.publisherRefs).toEqual([
      { source: "igdb", id: "20", name: "Rockstar Games" },
    ]);
  });

  it("links every franchise a game belongs to, not only the first", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1022,
          name: "Hyrule Warriors",
          franchises: [
            { id: 596, name: "The Legend of Zelda", games: [] },
            { id: 824, name: "Warriors", games: [] },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1022");

    expect(details.franchises).toEqual([
      { source: "igdb", id: "596", name: "The Legend of Zelda", games: [] },
      { source: "igdb", id: "824", name: "Warriors", games: [] },
    ]);
  });

  it("maps game modes and player perspectives", async () => {
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          game_modes: [{ name: "Single player" }, { name: "Multiplayer" }],
          player_perspectives: [{ name: "Third person" }],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    expect(details.gameModes).toEqual(["Single player", "Multiplayer"]);
    expect(details.playerPerspectives).toEqual(["Third person"]);
  });

  it("gives each franchise its own best known games, itself left out, at most 20", async () => {
    const gtaGames = Array.from({ length: 24 }, (_, i) => ({
      id: 3000 + i,
      name: `GTA ${i}`,
      total_rating_count: i,
    }));
    mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [
        {
          id: 1020,
          name: "Grand Theft Auto V",
          franchises: [
            {
              id: 6,
              name: "GTA",
              games: [{ id: 1020, name: "Grand Theft Auto V" }, ...gtaGames],
            },
            {
              id: 9,
              name: "Rockstar Universe",
              games: [
                { id: 3000, name: "GTA 0" },
                { id: 9999, name: "Red Dead Redemption" },
              ],
            },
          ],
        },
      ],
    });

    const details = await provider.getDetails("1020");

    const [gta, rockstar] = details.franchises;
    expect(gta.games).toHaveLength(20);
    expect(gta.games[0].title).toBe("GTA 23");
    expect(gta.games.map((g) => g.sourceId)).not.toContain("1020");
    // A game in two franchises shows in both: each carousel is its franchise.
    expect(rockstar.games.map((g) => g.sourceId)).toEqual(["3000", "9999"]);
  });

  describe("search and Steam signposting (CRE-10)", () => {
    // Every /games query is answered by body: the search's hits, a lookup by
    // id from `catalog`, or a compilation's members.
    function mockCatalog(opts: {
      hits?: object[];
      catalog?: { id: number }[];
      steam?: { game: number; uid: string }[];
    }) {
      const bodies: string[] = [];
      global.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
        const body = String(init?.body ?? "");
        bodies.push(body);
        let json: unknown;

        if (String(url).includes("id.twitch.tv")) json = TOKEN_RESPONSE;
        else if (String(url).includes("/external_games")) json = opts.steam;
        else if (body.startsWith("search ")) json = opts.hits;
        else {
          const bundles = /bundles = \(([\d,]+)\)/.exec(body);
          const ids = /where id = \(([\d,]+)\)/.exec(body);
          const wanted = (m: RegExpExecArray) => m[1].split(",").map(Number);
          json = (opts.catalog ?? []).filter((g) =>
            bundles
              ? (g as { bundles?: number[] }).bundles?.some((b) =>
                  wanted(bundles).includes(b),
                )
              : ids && wanted(ids).includes(g.id),
          );
        }

        return new Response(JSON.stringify(json), { status: 200 });
      }) as unknown as typeof fetch;
      return bodies;
    }

    const shape = (r: { sourceId: string; kind: unknown; via: unknown }) => [
      r.sourceId,
      r.kind,
      r.via,
    ];

    it("shows an add-on's game, saying the add-on matched", async () => {
      mockCatalog({
        hits: [
          {
            id: 215769,
            name: "Cyberpunk 2077: Phantom Liberty",
            game_type: 2,
            parent_game: 1877,
          },
        ],
        catalog: [{ id: 1877, name: "Cyberpunk 2077", game_type: 0 } as never],
      });

      const results = await provider.search("phantom liberty");

      expect(results.map(shape)).toEqual([
        ["1877", null, [{ kind: "ADDON", title: "Phantom Liberty" }]],
      ]);
    });

    it("folds editions and add-ons into their game, and opens a compilation into its games", async () => {
      const bodies = mockCatalog({
        hits: [
          { id: 1942, name: "The Witcher 3: Wild Hunt", game_type: 0 },
          {
            id: 141472,
            name: "The Witcher 3: Wild Hunt + Dark Souls III",
            game_type: 3,
          },
          {
            id: 22439,
            name: "The Witcher 3: Wild Hunt - Game of the Year Edition",
            game_type: 3,
            version_parent: 1942,
          },
          {
            id: 13166,
            name: "The Witcher 3: Wild Hunt - Blood and Wine",
            game_type: 2,
            parent_game: 1942,
          },
          {
            id: 372654,
            name: "The Witcher 3: Wild Hunt - Complete Edition: 10th Anniversary Edition",
            game_type: 0,
            version_parent: 119402,
          },
        ],
        catalog: [
          { id: 119402, game_type: 3, version_parent: 1942 } as never,
          {
            id: 1942,
            name: "The Witcher 3: Wild Hunt",
            bundles: [22439, 141472],
          } as never,
          { id: 11133, name: "Dark Souls III", bundles: [141472] } as never,
        ],
      });

      const results = await provider.search("witcher 3");

      expect(results.map(shape)).toEqual([
        ["1942", null, []],
        [
          "11133",
          null,
          [
            {
              kind: "COMPILATION",
              title: "The Witcher 3: Wild Hunt + Dark Souls III",
            },
          ],
        ],
      ]);
      expect(bodies.find((b) => b.startsWith("search "))).toContain(
        "where game_type != (5,6,7,14) | version_parent != null",
      );
    });

    it("climbs a port of a port to its game, and labels a remake", async () => {
      mockCatalog({
        hits: [
          {
            id: 132181,
            name: "Resident Evil 4",
            game_type: 8,
            parent_game: 974,
          },
          {
            id: 227780,
            name: "Resident Evil 4: Zeebo Edition",
            game_type: 11,
            parent_game: 130004,
          },
        ],
        catalog: [
          { id: 130004, game_type: 11, parent_game: 974 } as never,
          { id: 974, name: "Resident Evil 4", game_type: 0 } as never,
        ],
      });

      const results = await provider.search("resident evil 4");

      expect(results.map(shape)).toEqual([
        ["132181", "REMAKE", []],
        ["974", null, [{ kind: "PORT", title: "Zeebo Edition" }]],
      ]);
    });

    it("imports a Steam port or edition as the game it belongs to", async () => {
      mockCatalog({
        steam: [
          { game: 37088, uid: "611670" },
          { game: 1942, uid: "292030" },
          { game: 22439, uid: "499450" },
        ],
        catalog: [
          { id: 37088, game_type: 11, parent_game: 472 } as never,
          { id: 472, game_type: 0 } as never,
          { id: 1942, game_type: 0 } as never,
          { id: 22439, game_type: 3, version_parent: 1942 } as never,
        ],
      });

      const byAppId = await provider.matchSteamAppIds([
        "611670",
        "292030",
        "499450",
      ]);

      expect(Object.fromEntries(byAppId)).toEqual({
        "611670": "472",
        "292030": "1942",
        "499450": "1942",
      });
    });
  });

  describe("add-ons and other versions (CRE-10)", () => {
    // The details query asks for one id; the related query for the games
    // pointing at it. Answered by body, since both hit /games.
    function mockDetailsAndRelated(game: object, related: object[]) {
      const bodies: string[] = [];
      global.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
        const body = String(init?.body ?? "");
        bodies.push(body);
        const json = String(url).includes("id.twitch.tv")
          ? TOKEN_RESPONSE
          : String(url).includes("/game_time_to_beats")
            ? []
            : body.includes("parent_game =")
              ? related
              : [game];
        return new Response(JSON.stringify(json), { status: 200 });
      }) as unknown as typeof fetch;
      return bodies;
    }

    it("lists a game's add-ons by kind, named without the game's title", async () => {
      const bodies = mockDetailsAndRelated(
        { id: 1942, name: "The Witcher 3: Wild Hunt", game_type: 0 },
        [
          {
            id: 170450,
            name: "The Witcher 3: Wild Hunt - New Quest 'Fool's Gold'",
            game_type: 1,
            parent_game: 1942,
            first_release_date: 1433808000,
          },
          {
            id: 12503,
            name: "The Witcher 3: Wild Hunt - Hearts of Stone",
            game_type: 2,
            parent_game: 1942,
            first_release_date: 1444608000,
          },
          {
            id: 900,
            name: "Wolf Armor Pack",
            game_type: 13,
            parent_game: 1942,
          },
          {
            id: 403150,
            name: "The Witcher 3: Wild Hunt - Songs of the Past",
            game_type: 2,
            parent_game: 1942,
            release_dates: [{ date: 4102444800, date_format: 2 }],
          },
        ],
      );

      const details = await provider.getDetails("1942");

      expect(details.addons.map((a) => [a.title, a.kind, a.upcoming])).toEqual([
        ["Hearts of Stone", "EXPANSION", false],
        ["Songs of the Past", "EXPANSION", true],
        ["New Quest 'Fool's Gold'", "DLC", false],
        ["Wolf Armor Pack", "PACK", false],
      ]);
      expect(details.otherVersions).toEqual([]);
      // Editions (Game of the Year…) are never listed.
      expect(bodies.find((b) => b.includes("parent_game ="))).toContain(
        "version_parent = null",
      );
    });

    it("links a remake to its original and the original's other versions, both ways", async () => {
      const bodies = mockDetailsAndRelated(
        { id: 132181, name: "Resident Evil 4", game_type: 8, parent_game: 974 },
        [
          {
            id: 172560,
            name: "Resident Evil 4 VR",
            game_type: 8,
            parent_game: 974,
          },
          {
            id: 266717,
            name: "Resident Evil 4: Separate Ways",
            game_type: 2,
            parent_game: 132181,
          },
          { id: 974, name: "Resident Evil 4", game_type: 0 },
          // The original's own add-on belongs on the original's page.
          {
            id: 555,
            name: "Resident Evil 4: Bonus",
            game_type: 1,
            parent_game: 974,
          },
        ],
      );

      const details = await provider.getDetails("132181");

      expect(bodies.find((b) => b.includes("parent_game ="))).toContain(
        "(parent_game = 132181 | id = 974 | parent_game = 974)",
      );
      expect(details.otherVersions.map((v) => [v.sourceId, v.kind])).toEqual([
        ["974", "ORIGINAL"],
        ["172560", "REMAKE"],
      ]);
      expect(details.addons.map((a) => a.title)).toEqual(["Separate Ways"]);
    });

    it("lists an original's remakes and remasters, never a sibling main game", async () => {
      mockDetailsAndRelated(
        { id: 472, name: "The Elder Scrolls V: Skyrim", game_type: 0 },
        [
          {
            id: 19457,
            name: "The Elder Scrolls V: Skyrim - Special Edition",
            game_type: 9,
            parent_game: 472,
          },
          {
            id: 165192,
            name: "The Elder Scrolls V: Skyrim - Anniversary Edition",
            game_type: 0,
            parent_game: 472,
          },
        ],
      );

      const details = await provider.getDetails("472");

      expect(details.otherVersions.map((v) => [v.sourceId, v.kind])).toEqual([
        ["19457", "REMASTER"],
      ]);
    });

    it("keeps add-ons, editions and updates out of the franchise and similar games", async () => {
      mockDetailsAndRelated(
        {
          id: 1877,
          name: "Cyberpunk 2077",
          franchises: [
            {
              id: 1,
              name: "Cyberpunk",
              games: [
                {
                  id: 215769,
                  name: "Cyberpunk 2077: Phantom Liberty",
                  game_type: 2,
                },
                {
                  id: 263463,
                  name: "Cyberpunk 2077: 2.0 Update",
                  game_type: 14,
                },
                {
                  id: 277807,
                  name: "Cyberpunk 2077: Ultimate Edition",
                  game_type: 3,
                  version_parent: 1877,
                },
                { id: 300000, name: "Cyberpunk 2", game_type: 0 },
                { id: 5000, name: "Cyberpunk 2020" },
              ],
            },
          ],
          similar_games: [
            { id: 1942, name: "The Witcher 3: Wild Hunt", game_type: 0 },
            {
              id: 22439,
              name: "The Witcher 3: GOTY",
              game_type: 0,
              version_parent: 1942,
            },
          ],
        },
        [],
      );

      const details = await provider.getDetails("1877");

      expect(details.franchises[0].games.map((g) => g.title)).toEqual([
        "Cyberpunk 2",
        "Cyberpunk 2020",
      ]);
      expect(details.similarGames.map((g) => g.sourceId)).toEqual(["1942"]);
    });

    it("strips the game's title from an add-on's name only when it leads it", () => {
      expect(
        addonTitle("Cyberpunk 2077", "Cyberpunk 2077: Phantom Liberty"),
      ).toBe("Phantom Liberty");
      expect(
        addonTitle("Resident Evil 4", "Resident Evil 4 – Separate Ways"),
      ).toBe("Separate Ways");
      expect(addonTitle("Hades", "Supergiant Pack")).toBe("Supergiant Pack");
      expect(addonTitle("Doom", "Doom")).toBe("Doom");
    });
  });

  it("throws when IGDB returns no game for an id", async () => {
    mockFetchByUrl({ "id.twitch.tv": TOKEN_RESPONSE, "/games": [] });
    await expect(provider.getDetails("404")).rejects.toThrow(
      "Game not found on IGDB",
    );
  });

  it("reuses the cached access token across calls", async () => {
    const fn = mockFetchByUrl({ "id.twitch.tv": TOKEN_RESPONSE, "/games": [] });

    await provider.search("a");
    await provider.search("b");

    const tokenCalls = fn.mock.calls.filter(([url]) =>
      String(url).includes("id.twitch.tv"),
    );
    expect(tokenCalls).toHaveLength(1);
  });
  it("finds a game's id from its IGDB page slug", async () => {
    const fn = mockFetchByUrl({
      "id.twitch.tv": TOKEN_RESPONSE,
      "/games": [{ id: 14593 }],
    });

    await expect(provider.gameIdForSlug("hollow-knight")).resolves.toBe(
      "14593",
    );
    const [, init] = fn.mock.calls.find(([u]) => String(u).includes("/games"))!;
    expect(String((init as RequestInit).body)).toContain(
      'where slug = "hollow-knight"',
    );
  });

  it("never quotes a slug outside IGDB's alphabet into a query", async () => {
    const fn = mockFetchByUrl({ "id.twitch.tv": TOKEN_RESPONSE, "/games": [] });

    await expect(provider.gameIdForSlug('x"; fields *;')).resolves.toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it("rejects a non-numeric id without calling IGDB", async () => {
    const fn = mockFetchByUrl({ "id.twitch.tv": TOKEN_RESPONSE, "/games": [] });

    // Interpolated as `where id = NaN`, IGDB rejects the query and the caller
    // reads "catalogue unavailable" (502) for what is really a bad route.
    await expect(provider.getDetails("abc")).rejects.toMatchObject({
      status: 404,
    });
    expect(fn).not.toHaveBeenCalled();
  });

  it("sends the Twitch credentials in the body, never the query string", async () => {
    const fn = mockFetchByUrl({ "id.twitch.tv": TOKEN_RESPONSE, "/games": [] });

    await provider.search("a");

    const [url, init] = fn.mock.calls.find(([u]) =>
      String(u).includes("id.twitch.tv"),
    )!;
    expect(String(url)).not.toContain("client_secret");
    expect(String((init as RequestInit).body)).toContain("client_secret=");
  });

  describe("getSaga", () => {
    const stamp = (iso: string) => Date.parse(iso) / 1000;
    const game = (id: number, name: string, date?: string, type = 0) => ({
      game: {
        id,
        name,
        game_type: type,
        first_release_date: date ? stamp(date) : undefined,
        release_dates: date
          ? [{ date: stamp(date), date_format: 0 }]
          : [{ date_format: 7 }],
      },
    });

    function mockIgdb(collections: Record<number, unknown[]>) {
      const fn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = String(init?.body ?? "");
        let payload: unknown = TOKEN_RESPONSE;

        if (url.includes("/collection_memberships")) {
          const of = /where collection = (\d+)/.exec(body);
          payload = of
            ? collections[Number(of[1])]
            : Object.keys(collections).map((id) => ({
                collection: { id: Number(id) },
              }));
        }

        return Promise.resolve(
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      });
      global.fetch = fn as unknown as typeof fetch;
      return fn;
    }

    it("keeps the largest series' main games, in release order, the announced ones last", async () => {
      mockIgdb({
        18: [
          {
            ...game(2, "Assassin's Creed II", "2009-11-17"),
            collection: { id: 18, name: "Assassin's Creed" },
          },
          game(1, "Assassin's Creed", "2007-11-13"),
          game(3, "Assassin's Creed Hexe"),
          // A remaster isn't a game of the series of its own.
          game(4, "Assassin's Creed II Remastered", "2016-11-15", 9),
        ],
        12998: [
          {
            ...game(2, "Assassin's Creed II", "2009-11-17"),
            collection: { id: 12998, name: "Assassin's Creed II" },
          },
          game(5, "Assassin's Creed Brotherhood", "2010-11-16"),
        ],
      });

      const saga = await provider.getSaga("2");

      expect(saga?.key).toBe("IGDB:18");
      expect(saga?.title).toBe("Assassin's Creed");
      expect(
        saga?.members.map((m) => [
          m.sourceId,
          m.upcoming,
          m.releaseDatePrecision,
        ]),
      ).toEqual([
        ["1", false, "DAY"],
        ["2", false, "DAY"],
        ["3", true, "TBD"],
      ]);
    });

    it("has no saga for a game that's no main game of a series", async () => {
      mockIgdb({});

      await expect(provider.getSaga("2")).resolves.toBeNull();
    });

    it("never queries IGDB with something other than a game id", async () => {
      const fetch = mockIgdb({});

      await expect(provider.getSaga("1; fields *")).resolves.toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("game company page", () => {
    const COMPANY = {
      id: 1012,
      name: "FromSoftware",
      description: " A Tokyo studio. ",
      logo: { image_id: "cl1" },
      country: 392,
      start_date: 531187200,
      parent: { id: 9, name: "Kadokawa Corporation" },
      websites: [
        { url: "https://x.com/fromsoftware", type: 5 },
        { url: "https://www.fromsoftware.jp", type: 1 },
      ],
      developed: [1, 2],
      published: [3],
    };

    // Counts answer in call order: the developed list is counted first.
    function companyFetch(counts: { developed: number; published: number }) {
      const countBodies: string[] = [];
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200 });
      const fetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          if (url.includes("id.twitch.tv")) return json(TOKEN_RESPONSE);
          if (url.includes("/companies")) return json([COMPANY]);

          if (url.includes("/games/count")) {
            countBodies.push(String(init?.body));
            return json({
              count:
                countBodies.length === 1 ? counts.developed : counts.published,
            });
          }

          return json([
            { id: 2, name: "Elden Ring", game_type: 0 },
            { id: 1, name: "Demon's Souls", game_type: 8 },
          ]);
        },
      );
      global.fetch = fetch as unknown as typeof global.fetch;
      return { countBodies, fetch };
    }

    it("maps the company: country letters, founding year, parent and both counts", async () => {
      companyFetch({ developed: 2, published: 1 });

      const { page, gameIds } = await provider.getCompanyPage("1012", true);

      expect(page).toMatchObject({
        source: "igdb",
        kind: "COMPANY",
        id: "1012",
        name: "FromSoftware",
        description: "A Tokyo studio.",
        logoUrl: "https://images.igdb.com/igdb/image/upload/t_logo_med/cl1.png",
        country: "JP",
        foundedYear: 1986,
        homepage: "https://www.fromsoftware.jp",
        parent: { source: "igdb", id: "9", name: "Kadokawa Corporation" },
        developedCount: 2,
        publishedCount: 1,
        movieCount: 0,
        seriesCount: 0,
      });
      expect(page.knownFor.map((w) => [w.title, w.versionKind])).toEqual([
        ["Elden Ring", null],
        ["Demon's Souls", "REMAKE"],
      ]);
      expect(page.knownFor[0]).toMatchObject({ domain: "GAMES", type: null });
      expect(gameIds).toEqual({ DEVELOPED: [1, 2], PUBLISHED: [3] });
    });

    it("counts only games with a page of their own, adult ones left out unless allowed", async () => {
      const { countBodies } = companyFetch({ developed: 2, published: 1 });

      await provider.getCompanyPage("1012", false);

      expect(countBodies[0]).toContain("where id = (1,2)");
      expect(countBodies[0]).toContain("game_type = (0,4,8,9,10,12)");
      expect(countBodies[0]).toContain("version_parent = null");
      expect(countBodies[0]).toContain("themes != (42)");
    });

    it("pages through a company's games in the asked order", async () => {
      const { fetch } = companyFetch({ developed: 0, published: 0 });

      await provider.getGamesByIds(
        [5, 6, 7],
        "newest",
        { offset: 40, limit: 20 },
        true,
      );

      const body = String(fetch.mock.calls.at(-1)?.[1]?.body);
      expect(body).toContain("sort first_release_date desc");
      expect(body).toContain("limit 20; offset 40;");
      expect(body).not.toContain("themes !=");
    });

    it("maps a bare company to nulls, without asking for games it has none of", async () => {
      const fetch = mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/companies": [{ id: 5, name: "Tiny Studio", country: 999 }],
      });

      const { page, gameIds } = await provider.getCompanyPage("5", true);

      expect(page).toMatchObject({
        logoUrl: null,
        description: null,
        country: null,
        homepage: null,
        parent: null,
        foundedYear: null,
        developedCount: 0,
        publishedCount: 0,
        knownFor: [],
      });
      expect(gameIds).toEqual({ DEVELOPED: [], PUBLISHED: [] });
      expect(
        fetch.mock.calls.some(([url]) => String(url).includes("/games")),
      ).toBe(false);
    });

    it("answers a typed 404 for a company IGDB doesn't know", async () => {
      mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/companies": [],
      });

      await expect(provider.getCompanyPage("99", true)).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe("game franchise page", () => {
    it("counts a franchise's games with a page of their own and takes its best known cover", async () => {
      const bodies: string[] = [];
      global.fetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          const json = (body: unknown) =>
            new Response(JSON.stringify(body), { status: 200 });
          if (url.includes("id.twitch.tv")) return json(TOKEN_RESPONSE);
          bodies.push(String(init?.body));

          if (url.includes("/franchises")) {
            return json([
              { id: 596, name: "The Legend of Zelda", games: [1, 2, 3] },
            ]);
          }

          if (url.includes("/games/count")) return json({ count: 2 });
          return json([
            { id: 2, name: "Tingle", game_type: 0 },
            { id: 1, name: "Breath of the Wild", cover: { image_id: "bw" } },
          ]);
        },
      ) as unknown as typeof global.fetch;

      const { page, gameIds } = await provider.getFranchisePage("596", false);

      expect(page).toMatchObject({
        source: "igdb",
        id: "596",
        name: "The Legend of Zelda",
        gameCount: 2,
        coverUrl:
          "https://images.igdb.com/igdb/image/upload/t_cover_big/bw.jpg",
      });
      expect(page.knownFor.map((w) => w.title)).toEqual([
        "Tingle",
        "Breath of the Wild",
      ]);
      expect(gameIds).toEqual([1, 2, 3]);
      expect(bodies[1]).toContain("where id = (1,2,3)");
      expect(bodies[1]).toContain("themes != (42)");
    });

    it("counts nothing for a franchise IGDB lists no game in", async () => {
      mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/franchises": [{ id: 7, name: "Empty" }],
      });

      const { page, gameIds } = await provider.getFranchisePage("7", true);

      expect(page).toMatchObject({
        gameCount: 0,
        coverUrl: null,
        knownFor: [],
      });
      expect(gameIds).toEqual([]);
    });

    it("answers a typed 404 for a franchise IGDB doesn't know", async () => {
      mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/franchises": [],
      });

      await expect(provider.getFranchisePage("99", true)).rejects.toMatchObject(
        { status: 404, code: "catalog.franchise_not_found" },
      );
    });
  });

  describe("name search", () => {
    it("lists companies by how many games they worked on", async () => {
      mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/companies": [
          { id: 2850, name: "Nintendo of America", published: [1, 2] },
          {
            id: 70,
            name: "Nintendo",
            logo: { image_id: "nlogo" },
            country: 392,
            developed: [1, 2, 3],
            published: [4, 5, 6],
          },
        ],
      });

      const companies = await provider.searchCompanies('nin"tendo');

      expect(companies).toEqual([
        {
          id: "70",
          name: "Nintendo",
          logoUrl:
            "https://images.igdb.com/igdb/image/upload/t_logo_med/nlogo.png",
          country: "JP",
          developed: 3,
          published: 3,
        },
        expect.objectContaining({ id: "2850", developed: 0, published: 2 }),
      ]);
    });

    it("lists franchises largest first, with their most rated games' covers", async () => {
      mockFetchByUrl({
        "id.twitch.tv": TOKEN_RESPONSE,
        "/franchises": [
          { id: 24, name: "Mario Bros." },
          { id: 845, name: "Mario", games: [1, 2, 3, 4, 5] },
        ],
        "/games": [
          { id: 2, cover: { image_id: "odyssey" } },
          { id: 9, cover: { image_id: "elsewhere" } },
          { id: 1, cover: { image_id: "galaxy" } },
          { id: 4, cover: { image_id: "sunshine" } },
          { id: 5, cover: { image_id: "kart" } },
        ],
      });

      expect(await provider.searchFranchises("mario")).toEqual([
        {
          id: "845",
          name: "Mario",
          gameCount: 5,
          coverUrls: ["odyssey", "galaxy", "sunshine"].map(
            (id) =>
              `https://images.igdb.com/igdb/image/upload/t_cover_small/${id}.jpg`,
          ),
        },
        { id: "24", name: "Mario Bros.", gameCount: 0, coverUrls: [] },
      ]);
    });
  });
});
