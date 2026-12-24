import { toCompanyMatch, toPersonMatch } from "./tmdb-creator.mapper";
import {
  toMovieSummary,
  toStreamingOffers,
  toTvDetails,
  toTvSeason,
  toTvSummary,
} from "./tmdb.mapper";

describe("toStreamingOffers", () => {
  it("keeps what comes with a subscription, for free or with ads, per country", () => {
    const offers = toStreamingOffers({
      results: {
        FR: {
          flatrate: [{ provider_id: 8, provider_name: "Netflix" }],
          ads: [{ provider_id: 8, provider_name: "Netflix" }],
          rent: [{ provider_id: 2, provider_name: "Apple TV" }],
        },
        BE: { free: [{ provider_id: 311, provider_name: "Auvio" }] },
        DE: { buy: [{ provider_id: 3, provider_name: "Google Play" }] },
      },
    });

    expect(offers).toEqual([
      { region: "FR", providerId: 8 },
      { region: "BE", providerId: 311 },
    ]);
  });

  it("tells a response without offers from one that wasn't asked for them", () => {
    expect(toStreamingOffers({ results: {} })).toEqual([]);
    expect(toStreamingOffers(undefined)).toBeUndefined();
  });
});

describe("toPersonMatch", () => {
  it("keeps a person's trade and two titles they're known for", () => {
    expect(
      toPersonMatch({
        id: 137427,
        name: "Denis Villeneuve",
        profile_path: "/dv.jpg",
        known_for_department: "Directing",
        popularity: 5.7,
        known_for: [
          { title: "Premier Contact", poster_path: "/pc.jpg" },
          { name: "Une série", poster_path: null },
          { title: "Dune", poster_path: "/d.jpg", adult: true },
        ],
      }),
    ).toEqual({
      id: "137427",
      name: "Denis Villeneuve",
      photoUrl: "https://image.tmdb.org/t/p/w185/dv.jpg",
      role: "DIRECTING",
      knownFor: ["Premier Contact", "Une série"],
      coverUrls: ["https://image.tmdb.org/t/p/w500/pc.jpg"],
      popularity: 5.7,
    });
  });

  it("files a trade it doesn't list as crew", () => {
    expect(
      toPersonMatch({
        id: 1,
        name: "X",
        known_for_department: "Visual Effects",
      }).role,
    ).toBe("CREW");
  });
});

describe("toCompanyMatch", () => {
  it("keeps a company's logo and country", () => {
    expect(
      toCompanyMatch({
        id: 3,
        name: "Pixar",
        logo_path: "/p.png",
        origin_country: "US",
      }),
    ).toEqual({
      id: "3",
      name: "Pixar",
      logoUrl: "https://image.tmdb.org/t/p/w92/p.png",
      country: "US",
    });
    expect(
      toCompanyMatch({ id: 9, name: "A", origin_country: "" }).country,
    ).toBeNull();
  });
});

describe("isAdult", () => {
  it("follows a film's `adult` flag, false when TMDB leaves it out", () => {
    expect(toMovieSummary({ id: 1, title: "X", adult: true }).isAdult).toBe(
      true,
    );
    expect(toMovieSummary({ id: 1, title: "X" }).isAdult).toBe(false);
  });

  it("is always false for a show, whose catalogue has no such flag", () => {
    expect(toTvSummary({ id: 1, name: "X" }).isAdult).toBe(false);
  });
});

describe("empty dates", () => {
  it("gives no year for a film or show without a release date", () => {
    expect(toMovieSummary({ id: 1, title: "X", release_date: "" }).year).toBe(
      null,
    );
    expect(toTvSummary({ id: 1, name: "X", first_air_date: "" }).year).toBe(
      null,
    );
  });

  it("reads an empty season or episode air date as unknown", () => {
    const season = toTvSeason(
      { season_number: 1 },
      {
        air_date: "",
        episodes: [
          { episode_number: 1, air_date: "" },
          { episode_number: 2, air_date: null },
          { episode_number: 3, air_date: "2026-01-09" },
        ],
      },
    );

    expect(season.airDate).toBeNull();
    expect(season.episodes.map((e) => e.airDate)).toEqual([
      null,
      null,
      "2026-01-09",
    ]);
  });

  it("reads TMDB's 0 runtime and 0 vote as unknown", () => {
    const season = toTvSeason(
      { season_number: 1 },
      {
        vote_average: 0,
        episodes: [
          { episode_number: 1, runtime: 0, vote_average: 0, vote_count: 0 },
        ],
      },
    );

    expect(season.voteAverage).toBeNull();
    expect(season.episodes[0]).toMatchObject({
      runtimeMin: null,
      voteAverage: null,
      voteCount: null,
    });
  });
});

describe("toTvDetails runtime", () => {
  it("falls back on the episodes' median runtime, specials left out", () => {
    const season = (number: number, runtimes: number[]) =>
      toTvSeason(
        { season_number: number },
        {
          episodes: runtimes.map((runtime, i) => ({
            episode_number: i + 1,
            runtime,
          })),
        },
      );

    const details = toTvDetails({ id: 1, name: "X", episode_run_time: [] }, [
      season(0, [3, 3, 3, 3, 3]),
      season(1, [40, 44, 0]),
      season(2, [50]),
    ]);

    expect(details.runtimeMin).toBe(44);
  });
});
