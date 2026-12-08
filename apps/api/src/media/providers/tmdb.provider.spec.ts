import { ErrorCode, PREMIERE_NETWORKS } from "@loomkeep/shared/catalog";
import { MediaSource, MediaType } from "@loomkeep/shared/enums";
import { ConfigService } from "@nestjs/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import { mockFetchByUrl } from "../../test-utils/mock-fetch";
import { providerHttp } from "../../test-utils/stubs";
import { OmdbService } from "../omdb.service";
import { TmdbProvider } from "./tmdb.provider";

const FIXTURES = join(__dirname, "..", "..", "..", "test", "fixtures");

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(join(FIXTURES, name), "utf8"));
}

// Node defines global fetch lazily, which confuses vi.spyOn on restore;
// plain assignment + manual restore is more reliable.
const originalFetch = global.fetch;

describe("TmdbProvider", () => {
  let provider: TmdbProvider;

  beforeEach(() => {
    const config = { getOrThrow: vi.fn().mockReturnValue("test-token") };
    const omdb = { getRatings: vi.fn().mockResolvedValue([]) };
    const quota = { record: vi.fn() };
    provider = new TmdbProvider(
      config as unknown as ConfigService,
      omdb as unknown as OmdbService,
      providerHttp(quota),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("counts every attempt against the quota, retries included", async () => {
    // Counted once per call before, a 503 retried by fetchJson went missing
    // from /admin/services and from the quota alerts built on it.
    const quota = { record: vi.fn() };
    const counted = new TmdbProvider(
      {
        getOrThrow: vi.fn().mockReturnValue("test-token"),
      } as unknown as ConfigService,
      { getRatings: vi.fn() } as unknown as OmdbService,
      providerHttp(quota),
    );
    let calls = 0;
    global.fetch = vi.fn(() =>
      Promise.resolve(
        ++calls === 1
          ? new Response("", { status: 503 })
          : new Response(JSON.stringify({ results: [] }), { status: 200 }),
      ),
    ) as unknown as typeof fetch;

    vi.useFakeTimers();
    const search = counted.search("Inception", MediaType.MOVIE);
    await vi.runAllTimersAsync();
    await search;
    vi.useRealTimers();

    expect(quota.record).toHaveBeenCalledTimes(2);
    expect(quota.record).toHaveBeenCalledWith("tmdb");
  });

  it("maps movie search results to canonical summaries", async () => {
    mockFetchByUrl({
      "/search/movie": fixture("tmdb-search-movie.json"),
      "/search/tv": { results: [] },
    });

    const results = await provider.search("Inception", MediaType.MOVIE);

    expect(results).toEqual([
      {
        source: "TMDB",
        sourceId: "27205",
        type: MediaType.MOVIE,
        title: "Inception",
        originalTitle: "Inception",
        year: 2010,
        coverUrl:
          "https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg",
        isAdult: false,
      },
    ]);
  });

  it("searches both movies and series when no type is given", async () => {
    mockFetchByUrl({
      "/search/movie": fixture("tmdb-search-movie.json"),
      "/search/tv": fixture("tmdb-search-tv.json"),
    });

    const results = await provider.search("anything");

    expect(results.map((r) => r.type)).toEqual([
      MediaType.MOVIE,
      MediaType.SERIES,
    ]);
    expect(results[1].title).toBe("Breaking Bad");
  });

  describe("anime", () => {
    const frieren = {
      id: 209867,
      name: "Frieren: Beyond Journey's End",
      genre_ids: [16, 10759],
      original_language: "ja",
      origin_country: ["JP"],
    };
    const arcane = {
      id: 94605,
      name: "Arcane",
      genre_ids: [16, 10765],
      original_language: "en",
      origin_country: ["US"],
    };
    const yourName = {
      id: 372058,
      title: "Your Name.",
      genre_ids: [16, 10749],
      original_language: "ja",
    };
    const heat = {
      id: 949,
      title: "Heat",
      genre_ids: [80],
      original_language: "en",
    };

    beforeEach(() => {
      mockFetchByUrl({
        "/search/movie": { results: [yourName, heat] },
        "/search/tv": { results: [frieren, arcane] },
      });
    });

    it("files a Japanese animation as an anime, any other show as a series", async () => {
      const results = await provider.search("anything");

      expect(results.map((r) => [r.title, r.type])).toEqual([
        ["Your Name.", MediaType.MOVIE],
        ["Heat", MediaType.MOVIE],
        ["Frieren: Beyond Journey's End", MediaType.ANIME],
        ["Arcane", MediaType.SERIES],
      ]);
    });

    it("keeps the anime series and films alone under the anime filter", async () => {
      const page = await provider.searchPage("anything", MediaType.ANIME);

      expect(page.items.map((r) => [r.title, r.type])).toEqual([
        ["Your Name.", MediaType.MOVIE],
        ["Frieren: Beyond Journey's End", MediaType.ANIME],
      ]);
      expect(page.hasMore).toBe(true);
    });

    it("leaves the anime out of the series filter", async () => {
      const page = await provider.searchPage("anything", MediaType.SERIES);

      expect(page.items.map((r) => r.title)).toEqual(["Arcane"]);
    });
  });

  it("maps movie details with external IDs and no seasons", async () => {
    mockFetchByUrl({ "/movie/27205": fixture("tmdb-movie-details.json") });

    const details = await provider.getDetails("27205", MediaType.MOVIE);

    expect(details.summary.title).toBe("Inception");
    expect(details.genres).toEqual(["Action", "Science Fiction", "Adventure"]);
    expect(details.releaseDate).toBe("2010-07-15");
    expect(details.seasons).toEqual([]);
    expect(details.externalIds).toContainEqual({
      source: MediaSource.TMDB,
      externalId: "27205",
    });
    expect(details.externalIds).toContainEqual({
      source: MediaSource.IMDB,
      externalId: "tt1375666",
    });
  });

  it("captures dated releases by country and release type", async () => {
    mockFetchByUrl({
      "/movie/27205": {
        ...(fixture("tmdb-movie-details.json") as Record<string, unknown>),
        release_dates: {
          results: [
            {
              iso_3166_1: "US",
              release_dates: [
                { release_date: "2026-12-15T00:00:00.000Z", type: 1 },
              ],
            },
            {
              iso_3166_1: "FR",
              release_dates: [
                { release_date: "2026-12-16T00:00:00.000Z", type: 3 },
              ],
            },
          ],
        },
      },
    });
    const details = await provider.getDetails("27205", MediaType.MOVIE);
    expect(details.movieReleaseDates).toEqual([
      { country: "US", date: "2026-12-15", type: 1 },
      { country: "FR", date: "2026-12-16", type: 3 },
    ]);
  });

  it("keeps a film's countries of origin, not every co-producer", async () => {
    mockFetchByUrl({
      "/movie/27205": {
        ...(fixture("tmdb-movie-details.json") as Record<string, unknown>),
        origin_country: ["US"],
        production_countries: [{ iso_3166_1: "GB" }, { iso_3166_1: "US" }],
      },
    });

    const details = await provider.getDetails("27205", MediaType.MOVIE);

    expect(details.originCountries).toEqual(["US"]);
  });

  it("falls back to the production countries when TMDB names no origin", async () => {
    mockFetchByUrl({
      "/movie/27205": {
        ...(fixture("tmdb-movie-details.json") as Record<string, unknown>),
        origin_country: [],
        production_countries: [{ iso_3166_1: "fr" }, { iso_3166_1: "BE" }],
      },
    });

    const details = await provider.getDetails("27205", MediaType.MOVIE);

    expect(details.originCountries).toEqual(["FR", "BE"]);
  });

  it("resolves a TVDB series id to a TMDB summary via /find", async () => {
    mockFetchByUrl({
      "/find/81189": {
        tv_results: [
          {
            id: 1396,
            name: "Breaking Bad",
            first_air_date: "2008-01-20",
            poster_path: "/bb.jpg",
          },
        ],
        movie_results: [],
      },
    });

    const summary = await provider.findSeriesSummaryByTvdbId("81189");
    expect(summary).toMatchObject({
      source: "TMDB",
      sourceId: "1396",
      type: MediaType.SERIES,
      title: "Breaking Bad",
      year: 2008,
    });
  });

  it("returns null when /find has no TV result for the TVDB id", async () => {
    mockFetchByUrl({ "/find/999999": { tv_results: [], movie_results: [] } });

    await expect(
      provider.findSeriesSummaryByTvdbId("999999"),
    ).resolves.toBeNull();
  });

  describe("a long-running series", () => {
    const SEASONS = 12;

    function mockSeries(failing: (season: number) => boolean) {
      let inFlight = 0;
      let peak = 0;
      global.fetch = vi.fn(async (input: string | URL) => {
        const url = new URL(input.toString());
        const season = /\/season\/(\d+)$/.exec(url.pathname)?.[1];

        if (!season) {
          return Response.json({
            id: 1,
            name: "Long Show",
            seasons: Array.from({ length: SEASONS }, (_, i) => ({
              season_number: i + 1,
            })),
          });
        }

        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight--;
        return failing(Number(season))
          ? new Response("", { status: 404 })
          : Response.json({
              episodes: [{ episode_number: 1, name: `S${season}E1` }],
            });
      }) as unknown as typeof fetch;
      return { peak: () => peak };
    }

    it("asks TMDB for a few seasons at a time, not all at once", async () => {
      const series = mockSeries(() => false);

      const details = await provider.getDetails("1", MediaType.SERIES);

      expect(details.seasons).toHaveLength(SEASONS);
      expect(details.allSeasonsRead).toBe(true);
      expect(series.peak()).toBeLessThanOrEqual(4);
    });

    it("keeps the other seasons when one can't be read", async () => {
      mockSeries((season) => season === 3);

      const details = await provider.getDetails("1", MediaType.SERIES);

      expect(details.seasons.map((s) => s.number)).toEqual([
        1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      ]);
      // Season 3 wasn't withdrawn: a refresh must not drop it.
      expect(details.allSeasonsRead).toBe(false);
    });

    it("still fails when no season can be read", async () => {
      mockSeries(() => true);

      await expect(
        provider.getDetails("1", MediaType.SERIES),
      ).rejects.toThrow();
    });
  });

  it("maps series details with TVDB ID and per-season episodes (specials included)", async () => {
    mockFetchByUrl({
      "/tv/1396/season/0": fixture("tmdb-season-0.json"),
      "/tv/1396/season/1": fixture("tmdb-season-1.json"),
      "/tv/1396": fixture("tmdb-tv-details.json"),
    });

    const details = await provider.getDetails("1396", MediaType.SERIES);

    expect(details.summary).toMatchObject({
      type: MediaType.SERIES,
      title: "Breaking Bad",
    });
    // The TVDB ID is what makes a future TV Time import reconcilable.
    expect(details.externalIds).toContainEqual({
      source: MediaSource.TVDB,
      externalId: "81189",
    });
    expect(details.externalIds).toContainEqual({
      source: MediaSource.IMDB,
      externalId: "tt0903747",
    });

    expect(details.seasons.map((s) => s.number)).toEqual([0, 1]);
    const seasonOne = details.seasons.find((s) => s.number === 1);
    expect(seasonOne).toMatchObject({
      title: "Season 1",
      overview:
        "High school chemistry teacher Walter White's life is suddenly transformed.",
      coverUrl: "https://image.tmdb.org/t/p/w500/season1.jpg",
      airDate: "2008-01-20",
      voteAverage: 8.3,
    });
    expect(seasonOne?.episodes).toEqual([
      {
        number: 1,
        title: "Pilot",
        airDate: "2008-01-20",
        runtimeMin: 58,
        overview:
          "A high school chemistry teacher learns he has terminal cancer.",
        stillUrl: null,
        voteAverage: 8.1,
        voteCount: 210,
        episodeType: "standard",
      },
      {
        number: 2,
        title: "Cat's in the Bag...",
        airDate: "2008-01-27",
        runtimeMin: 48,
        overview: "Walt and Jesse attempt to dispose of the bodies.",
        stillUrl: null,
        voteAverage: 8.2,
        voteCount: 180,
        episodeType: "finale",
      },
    ]);
  });

  it("queries the episode listings in the requested language", async () => {
    const fetchMock = mockFetchByUrl({
      "/tv/1396/season/0": fixture("tmdb-season-0.json"),
      "/tv/1396/season/1": fixture("tmdb-season-1.json"),
      "/tv/1396": fixture("tmdb-tv-details.json"),
    });

    await provider.getDetails("1396", MediaType.SERIES, "fr");

    const seasonCall = fetchMock.mock.calls
      .map(([input]) => new URL(String(input)))
      .find((url) => url.pathname.endsWith("/season/1"));
    expect(seasonCall?.searchParams.get("language")).toBe("fr-FR");
  });

  it("drops the score of an episode nobody has voted on", async () => {
    mockFetchByUrl({
      "/tv/1396/season/0": { episodes: [] },
      "/tv/1396/season/1": {
        vote_average: 0,
        episodes: [{ episode_number: 1, vote_average: 0, vote_count: 0 }],
      },
      "/tv/1396": fixture("tmdb-tv-details.json"),
    });

    const details = await provider.getDetails("1396", MediaType.SERIES);

    const season = details.seasons.find((s) => s.number === 1);
    expect(season?.voteAverage).toBeNull();
    expect(season?.episodes[0]).toMatchObject({
      voteAverage: null,
      voteCount: null,
    });
  });

  it("maps a season's posters, deduplicated, in the viewer's language first", async () => {
    const fetchMock = mockFetchByUrl({
      "/tv/1396/season/2/images": {
        posters: [{ file_path: "/fr.jpg" }, { file_path: "/fr.jpg" }],
      },
    });

    const images = await provider.getSeasonImages("1396", 2, "fr");

    expect(images).toEqual({
      images: ["https://image.tmdb.org/t/p/w780/fr.jpg"],
    });
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get("include_image_language")).toBe("fr,en,null");
  });

  it("maps an episode's stills and YouTube videos, the main still first", async () => {
    mockFetchByUrl({
      "/tv/1396/season/1/episode/1": {
        still_path: "/main.jpg",
        images: {
          stills: [{ file_path: "/main.jpg" }, { file_path: "/other.jpg" }],
        },
        videos: {
          results: [
            { site: "YouTube", type: "Trailer", key: "abc" },
            { site: "Vimeo", type: "Clip", key: "def" },
          ],
        },
      },
    });

    const media = await provider.getEpisodeMedia("1396", 1, 1, "fr");

    expect(media).toEqual({
      images: [
        "https://image.tmdb.org/t/p/w780/main.jpg",
        "https://image.tmdb.org/t/p/w780/other.jpg",
      ],
      videos: [{ key: "abc", type: "Trailer" }],
    });
  });

  it("falls back to the median episode runtime, specials excluded, when episode_run_time is empty", async () => {
    // Most recent series ship an empty episode_run_time; without this their
    // watch time fell back to the generic 42-minute default.
    const special = { episode_number: 1, name: "Recap", runtime: 3 };
    mockFetchByUrl({
      "/tv/1396/season/0": {
        episodes: [special, { ...special, episode_number: 2 }],
      },
      "/tv/1396/season/1": {
        episodes: [
          { episode_number: 1, runtime: 58, still_path: "/pilot.jpg" },
          { episode_number: 2, runtime: 0 },
          { episode_number: 3, runtime: 48 },
          { episode_number: 4, runtime: 50 },
        ],
      },
      "/tv/1396": {
        ...(fixture("tmdb-tv-details.json") as object),
        episode_run_time: [],
      },
    });

    const details = await provider.getDetails("1396", MediaType.SERIES);

    expect(details.runtimeMin).toBe(50);
    const pilot = details.seasons.find((s) => s.number === 1)?.episodes[0];
    expect(pilot?.stillUrl).toBe("https://image.tmdb.org/t/p/w300/pilot.jpg");
    // TMDB's 0 means "unknown", not a zero-minute episode.
    expect(details.seasons[1].episodes[1].runtimeMin).toBeNull();
  });

  it("maps a person with a most-popular, deduped, poster-only knownFor list", async () => {
    mockFetchByUrl({
      "/person/62": {
        name: "Bryan Cranston",
        biography: "  An American actor.  ",
        birthday: "1956-03-07",
        deathday: null,
        place_of_birth: "Hollywood, California, USA",
        profile_path: "/bc.jpg",
        homepage: "https://bryancranston.com",
        external_ids: { imdb_id: "nm0186505", wikidata_id: "Q193815" },
        combined_credits: {
          cast: [
            // No poster → filtered out.
            { id: 1, media_type: "movie", title: "No Poster", popularity: 99 },
            {
              id: 1396,
              media_type: "tv",
              name: "Breaking Bad",
              first_air_date: "2008-01-20",
              poster_path: "/bb.jpg",
              popularity: 50,
            },
            {
              id: 27205,
              media_type: "movie",
              title: "Inception",
              release_date: "2010-07-15",
              poster_path: "/in.jpg",
              popularity: 80,
            },
            // Duplicate id → collapsed.
            {
              id: 1396,
              media_type: "tv",
              name: "Breaking Bad",
              poster_path: "/bb.jpg",
              popularity: 40,
            },
          ],
        },
      },
    });

    const person = await provider.getPerson("62");

    expect(person.name).toBe("Bryan Cranston");
    expect(person.description).toBe("An American actor."); // trimmed
    expect(person.subtitle).toBe("1956 · Hollywood, California, USA");
    expect(person.photoUrl).toBe("https://image.tmdb.org/t/p/w185/bc.jpg");
    expect(person.imdbId).toBe("nm0186505");
    expect(person.wikidataId).toBe("Q193815");
    expect(person.homepage).toBe("https://bryancranston.com");
    // Sorted by popularity desc (Inception 80 > Breaking Bad 50), deduped,
    // the poster-less credit dropped, types mapped from media_type.
    expect(
      person.knownFor.map((k) => ({ id: k.sourceId, type: k.type })),
    ).toEqual([
      { id: "27205", type: MediaType.MOVIE },
      { id: "1396", type: MediaType.SERIES },
    ]);
  });

  describe("getPersonPage", () => {
    const villeneuve = {
      id: 137427,
      name: "Denis Villeneuve",
      biography: "Cinéaste québécois.",
      birthday: "1967-10-03",
      place_of_birth: "Bécancour, Québec, Canada",
      profile_path: "/dv.jpg",
      known_for_department: "Directing",
      also_known_as: ["Дени Вильнёв"],
      external_ids: { imdb_id: "nm0898288", wikidata_id: "Q22350" },
      combined_credits: {
        cast: [
          {
            id: 11,
            media_type: "movie",
            title: "Making of Dune",
            release_date: "2021-10-01",
            character: "Self",
            genre_ids: [99],
          },
        ],
        crew: [
          {
            id: 693134,
            media_type: "movie",
            title: "Dune : Deuxième partie",
            release_date: "2024-02-27",
            department: "Directing",
            job: "Director",
          },
          {
            id: 438631,
            media_type: "movie",
            title: "Dune",
            release_date: "2021-09-15",
            department: "Directing",
            job: "Director",
          },
          {
            id: 438631,
            media_type: "movie",
            title: "Dune",
            release_date: "2021-09-15",
            department: "Writing",
            job: "Screenplay",
          },
          {
            id: 1170608,
            media_type: "movie",
            title: "Dune : Le Messie",
            department: "Directing",
            job: "Director",
          },
          // Same id as a film: TMDB series ids are another namespace.
          {
            id: 438631,
            media_type: "tv",
            name: "Dune: Prophecy",
            first_air_date: "2024-11-17",
            department: "Production",
            job: "Executive Producer",
            episode_count: 6,
          },
          {
            id: 7,
            media_type: "movie",
            title: "Arrival",
            release_date: "2016-09-01",
            department: "Visual Effects",
            job: "Consultant",
          },
        ],
      },
    };
    const noShorts = { results: [], total_pages: 1 };

    it("groups every credit by department, the best-known one first, oldest work first", async () => {
      mockFetchByUrl({
        "/person/137427": villeneuve,
        "/discover/movie": noShorts,
      });

      const page = await provider.getPersonPage("137427", "fr");

      expect(page).toMatchObject({
        source: "tmdb",
        id: "137427",
        name: "Denis Villeneuve",
        photoUrl: "https://image.tmdb.org/t/p/h632/dv.jpg",
        description: "Cinéaste québécois.",
        birthday: "1967-10-03",
        knownFor: "DIRECTING",
        alsoKnownAs: ["Дени Вильнёв"],
        imdbId: "nm0898288",
        wikidataId: "Q22350",
      });
      expect(page.groups.map((g) => g.key)).toEqual([
        "DIRECTING",
        "WRITING",
        "PRODUCTION",
        "CREW",
        "ACTING",
      ]);
      // Undated is an announcement: last, and upcoming.
      expect(page.groups[0].works.map((w) => [w.title, w.upcoming])).toEqual([
        ["Dune", false],
        ["Dune : Deuxième partie", false],
        ["Dune : Le Messie", true],
      ]);
    });

    it("keeps appearances as oneself, and tells films from series sharing an id", async () => {
      mockFetchByUrl({
        "/person/137427": villeneuve,
        "/discover/movie": noShorts,
      });

      const page = await provider.getPersonPage("137427", "fr");
      const group = (key: string) => page.groups.find((g) => g.key === key)!;

      expect(group("ACTING").works).toEqual([
        expect.objectContaining({
          title: "Making of Dune",
          character: "Self",
          genreIds: [99],
          jobs: [],
        }),
      ]);
      expect(group("PRODUCTION").works).toEqual([
        expect.objectContaining({
          type: MediaType.SERIES,
          sourceId: "438631",
          jobs: ["Executive Producer"],
          episodeCount: 6,
          status: null,
        }),
      ]);
      expect(group("WRITING").works[0]).toMatchObject({
        type: MediaType.MOVIE,
        sourceId: "438631",
        jobs: ["Screenplay"],
      });
    });

    it("falls back to the English biography when TMDB has no translation", async () => {
      const fetch = mockFetchByUrl([
        ["/discover/movie", noShorts],
        ["language=fr", { ...villeneuve, biography: "" }],
        ["language=en-US", { id: 137427, biography: "Quebec filmmaker." }],
      ]);

      const page = await provider.getPersonPage("137427", "fr");

      expect(page.description).toBe("Quebec filmmaker.");
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it("tells works and shorts from appearances and mentions, and ranks groups on works alone", async () => {
      const movie = (id: number, title: string, extra: object) => ({
        id,
        media_type: "movie",
        title,
        release_date: "2017-01-01",
        ...extra,
      });
      const fetch = mockFetchByUrl([
        [
          "page=1",
          { results: [{ id: 99343 }, { id: 1111185 }], total_pages: 2 },
        ],
        ["page=2", { results: [{ id: 600 }], total_pages: 2 }],
        [
          "/person/137427",
          {
            ...villeneuve,
            known_for_department: null,
            combined_credits: {
              cast: [
                movie(1111185, "Lucid Dreams: The Making of Enemy", {
                  character: "Self",
                  genre_ids: [99],
                }),
                movie(2, "Se souvenir des cendres", { genre_ids: [99] }),
                movie(3, "Pink Panther", { character: "Himself" }),
                movie(4, "Zigrail", { character: "Denis", genre_ids: [18] }),
                {
                  id: 5,
                  media_type: "tv",
                  name: "The Late Show",
                  first_air_date: "2015-09-08",
                  character: "Self - Guest",
                  genre_ids: [10767],
                },
              ],
              crew: [
                movie(99343, "Next Floor", {
                  department: "Directing",
                  job: "Director",
                }),
                movie(6, "Hope", { department: "Crew", job: "Thanks" }),
                movie(7, "Cornouailles", { department: "Crew", job: "Intern" }),
                movie(8, "Mars et Avril", {
                  department: "Crew",
                  job: "Thanks",
                }),
                movie(8, "Mars et Avril", {
                  department: "Crew",
                  job: "Consultant",
                }),
              ],
            },
          },
        ],
      ]);

      const page = await provider.getPersonPage("137427", "fr");
      const kinds = (key: string) =>
        Object.fromEntries(
          page.groups
            .find((g) => g.key === key)!
            .works.map((w) => [w.title, w.kind]),
        );

      expect(kinds("ACTING")).toEqual({
        "Lucid Dreams: The Making of Enemy": "DOCUMENTARY",
        "Se souvenir des cendres": "DOCUMENTARY",
        "Pink Panther": "CAMEO",
        Zigrail: "WORK",
        "The Late Show": "TV_APPEARANCE",
      });
      expect(kinds("CREW")).toEqual({
        Hope: "THANKS",
        Cornouailles: "WORK",
        "Mars et Avril": "WORK",
      });
      expect(kinds("DIRECTING")).toEqual({ "Next Floor": "SHORT" });
      // Acting has the most credits but a single work; Crew has two.
      expect(page.groups.map((g) => g.key)).toEqual([
        "CREW",
        "DIRECTING",
        "ACTING",
      ]);
      const discover = fetch.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes("/discover/movie"));
      expect(discover).toHaveLength(2);
      expect(discover[0]).toContain("with_people=137427");
      expect(discover[0]).toContain("with_runtime.lte=40");
    });

    it("never puts a non-numeric id into a TMDB path", async () => {
      mockFetchByUrl({});

      await expect(provider.getPersonPage("../account")).rejects.toMatchObject({
        code: ErrorCode.CatalogPersonNotFound,
      });
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe("ids from a page's URL", () => {
    it.each([
      [
        "getDetails (movie)",
        ErrorCode.CatalogItemNotFound,
        (p: TmdbProvider) => p.getDetails("1/../../account", MediaType.MOVIE),
      ],
      [
        "getDetails (series)",
        ErrorCode.CatalogItemNotFound,
        (p: TmdbProvider) => p.getDetails("1?x=", MediaType.SERIES),
      ],
      [
        "getExtras",
        ErrorCode.CatalogItemNotFound,
        (p: TmdbProvider) =>
          p.getExtras("../account", MediaType.MOVIE, "fr", "FR"),
      ],
      [
        "getPerson",
        ErrorCode.CatalogPersonNotFound,
        (p: TmdbProvider) => p.getPerson("../account"),
      ],
    ])(
      "%s never puts a non-numeric id into a TMDB path",
      async (_name, code, call) => {
        mockFetchByUrl({});

        await expect(call(provider)).rejects.toMatchObject({ code });
        expect(global.fetch).not.toHaveBeenCalled();
      },
    );
  });

  describe("getSaga", () => {
    it("lists a film's collection in release order, an unreleased part marked upcoming", async () => {
      mockFetchByUrl({
        "/movie/438631": { id: 438631, belongs_to_collection: { id: 726871 } },
        "/collection/726871": {
          id: 726871,
          name: "Dune - Saga",
          parts: [
            {
              id: 1170608,
              title: "Dune : Troisième partie",
              release_date: "2999-12-18",
            },
            {
              id: 693134,
              title: "Dune : Deuxième partie",
              release_date: "2024-02-27",
            },
            { id: 438631, title: "Dune", release_date: "2021-09-15" },
          ],
        },
      });

      const saga = await provider.getSaga("438631", "fr");

      expect(saga?.key).toBe("TMDB:726871");
      expect(saga?.title).toBe("Dune - Saga");
      expect(saga?.members.map((m) => [m.sourceId, m.upcoming])).toEqual([
        ["438631", false],
        ["693134", false],
        ["1170608", true],
      ]);
    });

    it("never puts a non-numeric id into a TMDB path", async () => {
      mockFetchByUrl({});

      expect(await provider.getSaga("../account")).toBeNull();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("finds no saga for a film outside any collection", async () => {
      mockFetchByUrl({ "/movie/1": { id: 1, belongs_to_collection: null } });

      expect(await provider.getSaga("1")).toBeNull();
    });
  });

  describe("getExtras", () => {
    it("lists the asked region's offers by kind, with provider ids and one entry per service", async () => {
      const netflix = {
        provider_id: 8,
        provider_name: "Netflix",
        logo_path: "/n.png",
      };
      mockFetchByUrl({
        "/tv/1396": {
          id: 1396,
          "watch/providers": {
            results: {
              FR: {
                link: "https://www.themoviedb.org/tv/1396/watch?locale=FR",
                flatrate: [
                  netflix,
                  {
                    provider_id: 1796,
                    provider_name: "Netflix Standard with Ads",
                  },
                ],
                ads: [{ provider_id: 300, provider_name: "Pluto TV" }],
                buy: [{ provider_id: 2, provider_name: "Apple TV Store" }],
              },
              BE: {
                flatrate: [{ provider_id: 337, provider_name: "Disney Plus" }],
              },
            },
          },
        },
      });

      const fr = await provider.getExtras(
        "1396",
        MediaType.SERIES,
        undefined,
        "FR",
      );
      const be = await provider.getExtras(
        "1396",
        MediaType.SERIES,
        undefined,
        "BE",
      );

      expect(fr.watchProviders).toEqual({
        region: "FR",
        flatrate: [
          {
            id: 8,
            name: "Netflix",
            logoUrl: "https://image.tmdb.org/t/p/w92/n.png",
          },
        ],
        free: [],
        ads: [{ id: 300, name: "Pluto TV", logoUrl: null }],
        rent: [],
        buy: [{ id: 2, name: "Apple TV Store", logoUrl: null }],
        link: "https://www.themoviedb.org/tv/1396/watch?locale=FR",
      });
      expect(be.watchProviders.flatrate.map((p) => p.id)).toEqual([337]);
    });

    it("keeps an ad-tier plan whose full service isn't offered", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          "watch/providers": {
            results: {
              FR: {
                flatrate: [
                  {
                    provider_id: 2100,
                    provider_name: "Amazon Prime Video with Ads",
                  },
                ],
              },
            },
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.watchProviders.flatrate.map((p) => p.id)).toEqual([2100]);
    });

    it("sends the requested language, defaulting to English", async () => {
      let requestedUrl = "";
      global.fetch = vi.fn((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(
          new Response(JSON.stringify({ id: 27205 }), { status: 200 }),
        );
      }) as typeof fetch;

      await provider.getExtras("27205", MediaType.MOVIE, undefined, "FR");
      expect(decodeURIComponent(requestedUrl)).toContain("language=en-US");

      await provider.getExtras("27205", MediaType.MOVIE, "fr", "FR");
      expect(decodeURIComponent(requestedUrl)).toContain("language=fr-FR");
    });

    it("maps tagline and TMDB's own vote rating, linked to the TMDB page", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          tagline: "Your mind is the scene of the crime.",
          vote_average: 8.369,
          vote_count: 35000,
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.tagline).toBe("Your mind is the scene of the crime.");
      expect(extras.ratings).toEqual([
        {
          source: "TMDB",
          score: "8.4/10 (35000)",
          url: "https://www.themoviedb.org/movie/27205",
        },
      ]);
    });

    it("omits the TMDB rating when the vote count is missing", async () => {
      mockFetchByUrl({
        "/movie/27205": { id: 27205, vote_average: 8.4 },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.ratings).toEqual([]);
    });

    it("maps a movie's director from credits.crew, deduped, with its production companies", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          production_companies: [{ id: 923, name: "Legendary Pictures" }],
          credits: {
            crew: [
              { id: 525, name: "Christopher Nolan", job: "Director" },
              { id: 525, name: "Christopher Nolan", job: "Director" },
              { id: 2, name: "Someone Else", job: "Producer" },
            ],
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.directors).toEqual(["Christopher Nolan"]);
      expect(extras.directorRefs).toEqual([
        { source: "tmdb", id: "525", name: "Christopher Nolan" },
      ]);
      expect(extras.productionCompanyRefs).toEqual([
        { source: "tmdb", id: "923", name: "Legendary Pictures" },
      ]);
      expect(extras.networkRefs).toEqual([]);
    });

    it("maps a series' creators from created_by, not credits.crew, with its networks", async () => {
      mockFetchByUrl({
        "/tv/1396": {
          id: 1396,
          created_by: [{ id: 66633, name: "Vince Gilligan" }],
          networks: [{ id: 174, name: "AMC" }],
          credits: {
            crew: [{ id: 2, name: "Someone Else", job: "Director" }],
          },
        },
      });

      const extras = await provider.getExtras(
        "1396",
        MediaType.SERIES,
        undefined,
        "FR",
      );

      expect(extras.directors).toEqual(["Vince Gilligan"]);
      expect(extras.directorRefs).toEqual([
        { source: "tmdb", id: "66633", name: "Vince Gilligan" },
      ]);
      expect(extras.networkRefs).toEqual([
        { source: "tmdb", id: "174", name: "AMC" },
      ]);
    });

    it("picks the official trailer over other YouTube videos", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          videos: {
            results: [
              { site: "YouTube", type: "Teaser", key: "teaser1" },
              {
                site: "YouTube",
                type: "Trailer",
                key: "trailer1",
                official: false,
              },
              {
                site: "YouTube",
                type: "Trailer",
                key: "trailer2",
                official: true,
              },
              { site: "Vimeo", type: "Trailer", key: "vimeo1" },
            ],
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.trailerVideoId).toBe("trailer2");
    });

    it("falls back to the first YouTube trailer when none is official", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          videos: {
            results: [{ site: "YouTube", type: "Trailer", key: "trailer1" }],
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.trailerVideoId).toBe("trailer1");
    });

    it("returns no trailer when TMDB lists none", async () => {
      mockFetchByUrl({ "/movie/27205": { id: 27205 } });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.trailerVideoId).toBeNull();
    });

    it("maps a movie's certification, preferring FR over US", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          release_dates: {
            results: [
              {
                iso_3166_1: "US",
                release_dates: [{ certification: "PG-13" }],
              },
              { iso_3166_1: "FR", release_dates: [{ certification: "12" }] },
            ],
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.contentRating).toBe("12");
    });

    it("falls back to the US certification when there is no FR one", async () => {
      mockFetchByUrl({
        "/movie/27205": {
          id: 27205,
          release_dates: {
            results: [
              {
                iso_3166_1: "US",
                release_dates: [{ certification: "PG-13" }],
              },
            ],
          },
        },
      });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.contentRating).toBe("PG-13");
    });

    it("maps a series' certification from content_ratings", async () => {
      mockFetchByUrl({
        "/tv/1396": {
          id: 1396,
          content_ratings: {
            results: [
              { iso_3166_1: "US", rating: "TV-MA" },
              { iso_3166_1: "FR", rating: "16" },
            ],
          },
        },
      });

      const extras = await provider.getExtras(
        "1396",
        MediaType.SERIES,
        undefined,
        "FR",
      );

      expect(extras.contentRating).toBe("16");
    });

    it("returns no certification when TMDB reports none", async () => {
      mockFetchByUrl({ "/movie/27205": { id: 27205 } });

      const extras = await provider.getExtras(
        "27205",
        MediaType.MOVIE,
        undefined,
        "FR",
      );

      expect(extras.contentRating).toBeNull();
    });
  });

  describe("listWatchProviders", () => {
    it("merges the film and series lists, most used in the region first, and caches them", async () => {
      mockFetchByUrl({
        "/watch/providers/movie": {
          results: [
            {
              provider_id: 2,
              provider_name: "Apple TV Store",
              display_priorities: { FR: 6 },
            },
            {
              provider_id: 8,
              provider_name: "Netflix",
              display_priorities: { FR: 0 },
            },
            {
              provider_id: 1796,
              provider_name: "Netflix Standard with Ads",
              display_priorities: { FR: 1 },
            },
          ],
        },
        "/watch/providers/tv": {
          results: [
            {
              provider_id: 8,
              provider_name: "Netflix",
              display_priorities: { FR: 0 },
            },
            {
              provider_id: 381,
              provider_name: "Canal+",
              display_priorities: { FR: 8 },
            },
          ],
        },
      });

      const providers = await provider.listWatchProviders("FR");
      await provider.listWatchProviders("FR");

      expect(providers.map((p) => p.id)).toEqual([8, 2, 381]);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("listPremieres", () => {
    const show = (
      id: number,
      name: string,
      first_air_date: string,
      extra: Record<string, unknown> = {},
    ) => ({
      id,
      name,
      original_name: name,
      first_air_date,
      poster_path: `/p${id}.jpg`,
      backdrop_path: null,
      origin_country: ["US"],
      genre_ids: [18],
      popularity: 5,
      overview: "",
      ...extra,
    });
    const page = (results: unknown[]) => ({
      page: 1,
      results,
      total_pages: 1,
      total_results: results.length,
    });
    const now = new Date("2026-11-15T10:00:00Z");

    it("merges every network's premieres soonest first, each series once, and caches them", async () => {
      const fetchMock = mockFetchByUrl([
        [
          "with_networks=213&",
          page([
            show(2, "The Altruists", "2026-11-19", { popularity: 9 }),
            show(3, "Shared", "2026-11-20"),
          ]),
        ],
        [
          "with_networks=290&",
          page([
            show(1, "La Comtesse de Monte-Cristo", "2026-11-16", {
              origin_country: ["FR"],
              overview: "  Une vengeance.  ",
            }),
            show(3, "Shared", "2026-11-20"),
            show(4, "No poster", "2026-11-17", { poster_path: null }),
            show(5, "地雷グリコ", "2026-11-18", {
              origin_country: ["JP"],
              genre_ids: [16, 18],
            }),
          ]),
        ],
        ["/discover/tv", page([])],
      ]);

      const premieres = await provider.listPremieres("fr", now);
      await provider.listPremieres("fr", now);

      expect(premieres.map((p) => [p.title, p.networkName])).toEqual([
        ["La Comtesse de Monte-Cristo", "TF1"],
        ["The Altruists", "Netflix"],
        ["Shared", "Netflix"],
      ]);
      expect(premieres[0]).toMatchObject({
        sourceId: "1",
        originalTitle: null,
        overview: "Une vengeance.",
        originCountries: ["FR"],
      });
      expect(premieres[1].overview).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(PREMIERE_NETWORKS.length);
    });

    it("asks for fiction premiering from yesterday to eight weeks out", async () => {
      const fetchMock = mockFetchByUrl({ "/discover/tv": page([]) });

      await provider.listPremieres("fr", now);

      const url = new URL(String(fetchMock.mock.calls[0][0]));
      expect(url.searchParams.get("first_air_date.gte")).toBe("2026-11-14");
      expect(url.searchParams.get("first_air_date.lte")).toBe("2027-01-11");
      expect(url.searchParams.get("with_type")).toBe("2|4");
      expect(url.searchParams.get("language")).toBe("fr-FR");
    });
  });

  describe("discovery shelves", () => {
    const page = (results: unknown[], total_pages = 1) => ({
      page: 1,
      results,
      total_pages,
      total_results: results.length,
    });
    const now = new Date("2026-12-08T10:00:00Z");

    it("asks a service for its recent subscription titles, and caches the page", async () => {
      const fetchMock = mockFetchByUrl({
        "/discover/movie": page(
          [{ id: 7, title: "Film", release_date: "2026-11-20", popularity: 3 }],
          2,
        ),
      });

      const result = await provider.discoverOnService(
        "movie",
        8,
        "FR",
        "recent",
        1,
        "fr",
        now,
      );
      await provider.discoverOnService(
        "movie",
        8,
        "FR",
        "recent",
        1,
        "fr",
        now,
      );

      const url = new URL(String(fetchMock.mock.calls[0][0]));
      expect(url.searchParams.get("watch_region")).toBe("FR");
      expect(url.searchParams.get("with_watch_providers")).toBe("8");
      expect(url.searchParams.get("with_watch_monetization_types")).toBe(
        "flatrate|free|ads",
      );
      expect(url.searchParams.get("primary_release_date.gte")).toBe(
        "2026-09-09",
      );
      expect(url.searchParams.get("primary_release_date.lte")).toBe(
        "2026-12-08",
      );
      expect(result).toEqual({
        items: [
          expect.objectContaining({
            sourceId: "7",
            type: MediaType.MOVIE,
            popularity: 3,
          }),
        ],
        hasMore: true,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("takes new fiction series for recent, and known older titles otherwise", async () => {
      const fetchMock = mockFetchByUrl({ "/discover/tv": page([]) });

      await provider.discoverOnService("tv", 8, "FR", "recent", 1, "fr", now);
      await provider.discoverOnService("tv", 8, "FR", "older", 1, "fr", now);

      const recent = new URL(String(fetchMock.mock.calls[0][0]));
      expect(recent.searchParams.get("first_air_date.gte")).toBe("2026-09-09");
      expect(recent.searchParams.get("with_type")).toBe("2|4");
      // Wrestling and children's shows TMDB files as scripted.
      expect(recent.searchParams.get("without_genres")).toBe(
        "10762,10763,10764,10766,10767",
      );
      const older = new URL(String(fetchMock.mock.calls[1][0]));
      expect(older.searchParams.get("first_air_date.lte")).toBe("2026-09-09");
      expect(older.searchParams.get("first_air_date.gte")).toBeNull();
      expect(older.searchParams.get("vote_count.gte")).toBe("50");
    });

    it("keeps only films and series from the trending list, no adult film", async () => {
      mockFetchByUrl({
        "/trending/all/week": page([
          { id: 1, media_type: "movie", title: "Film" },
          { id: 2, media_type: "tv", name: "Show" },
          { id: 3, media_type: "person", name: "Actor" },
          { id: 4, media_type: "movie", title: "X", adult: true },
        ]),
      });

      const result = await provider.trendingPage(1, "fr", now);

      expect(result.items.map((i) => [i.sourceId, i.type])).toEqual([
        ["1", MediaType.MOVIE],
        ["2", MediaType.SERIES],
      ]);
      expect(result.hasMore).toBe(false);
    });

    it("asks for the films in cinemas of the region", async () => {
      const fetchMock = mockFetchByUrl({ "/movie/now_playing": page([]) });

      await provider.nowPlaying("BE", 2, "fr", now);

      const url = new URL(String(fetchMock.mock.calls[0][0]));
      expect(url.searchParams.get("region")).toBe("BE");
      expect(url.searchParams.get("page")).toBe("2");
    });
  });

  describe("studio pages", () => {
    const movie = (id: number, title: string, votes: number) => ({
      id,
      title,
      release_date: "2016-10-21",
      vote_count: votes,
    });

    it("reads a company with its parent, its counts and its most voted titles", async () => {
      const fetch = mockFetchByUrl([
        [
          "/company/3",
          {
            id: 3,
            name: "Pixar",
            headquarters: "Emeryville, California",
            origin_country: "US",
            logo_path: "/pixar.png",
            description: "",
            parent_company: { id: 2, name: "Walt Disney Pictures" },
          },
        ],
        [
          "/discover/movie",
          {
            page: 1,
            total_pages: 2,
            total_results: 30,
            results: [movie(1, "Coco", 20000), movie(2, "Up", 19000)],
          },
        ],
        [
          "/discover/tv",
          { page: 1, total_pages: 1, total_results: 2, results: [] },
        ],
      ]);

      const page = await provider.getStudioPage("COMPANY", "3", "fr");

      expect(page).toMatchObject({
        kind: "COMPANY",
        name: "Pixar",
        logoUrl: "https://image.tmdb.org/t/p/w300/pixar.png",
        description: null,
        country: "US",
        parent: { source: "tmdb", id: "2", name: "Walt Disney Pictures" },
        movieCount: 30,
        seriesCount: 2,
      });
      expect(page.knownFor.map((w) => w.title)).toEqual(["Coco", "Up"]);
      const discover = fetch.mock.calls
        .map(([url]) => String(url))
        .find((url) => url.includes("/discover/movie"))!;
      expect(discover).toContain("with_companies=3");
      expect(discover).toContain("sort_by=vote_count.desc");
    });

    it("pages a network's series, newest first, and has no films for it", async () => {
      const fetch = mockFetchByUrl({
        "/network/49": { id: 49, name: "HBO" },
        "/discover/tv": {
          page: 2,
          total_pages: 20,
          total_results: 382,
          results: [
            { id: 1399, name: "Game of Thrones", first_air_date: "2011-04-17" },
          ],
        },
      });

      const works = await provider.getStudioWorks(
        "NETWORK",
        "49",
        MediaType.SERIES,
        "newest",
        2,
        "fr",
      );
      const films = await provider.getStudioWorks(
        "NETWORK",
        "49",
        MediaType.MOVIE,
        "known",
        1,
      );

      expect(works).toMatchObject({ hasMore: true, total: 382 });
      expect(works.items[0]).toMatchObject({
        type: MediaType.SERIES,
        sourceId: "1399",
        year: 2011,
      });
      const url = String(fetch.mock.calls[0][0]);
      expect(url).toContain("with_networks=49");
      expect(url).toContain("sort_by=first_air_date.desc");
      expect(url).toContain("page=2");
      expect(films).toEqual({ items: [], hasMore: false, total: 0 });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("never puts a non-numeric id into a TMDB path", async () => {
      mockFetchByUrl({});

      await expect(
        provider.getStudioPage("COMPANY", "../account"),
      ).rejects.toMatchObject({ code: ErrorCode.CatalogStudioNotFound });
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });
});
