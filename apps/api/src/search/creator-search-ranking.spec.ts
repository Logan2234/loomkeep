import { describe, expect, it } from "vitest";
import { rankCreators, type CreatorMatches } from "./creator-search-ranking";

const none: CreatorMatches = {
  people: null,
  studios: null,
  authors: null,
  gameCompanies: null,
  franchises: null,
  artists: null,
};

const person = (id: string, name: string, popularity: number) => ({
  id,
  name,
  photoUrl: null,
  role: "DIRECTING" as const,
  knownFor: ["Dune"],
  coverUrls: [],
  popularity,
});

const author = (id: string, name: string, workCount: number) => ({
  id,
  name,
  photoUrl: `https://covers.openlibrary.org/a/olid/${id}-M.jpg?default=false`,
  workCount,
  topWork: "Carrie",
});

const names = (hits: { name: string; strong: boolean }[]) =>
  hits.map((h) => `${h.name}${h.strong ? "" : " (weak)"}`);

describe("rankCreators", () => {
  it("keeps little-known namesakes as weak matches", () => {
    const hits = rankCreators(
      "villeneuve",
      {
        ...none,
        people: [
          person("137427", "Denis Villeneuve", 5.7),
          person("763390", "Gilles Villeneuve", 0.5),
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual([
      "Denis Villeneuve",
      "Gilles Villeneuve (weak)",
    ]);
  });

  it("keeps the author record with the most works for a name", () => {
    const hits = rankCreators(
      "stephen king",
      {
        ...none,
        authors: [
          author("OL19981A", "Stephen King", 669),
          author("OL7829294A", "Stephen King", 72),
          author("OL1A", "Stephen Kingsley", 62),
        ],
      },
      "all",
    );

    expect(hits.map((h) => h.id)).toEqual(["OL19981A", "OL1A"]);
    expect(hits[1].strong).toBe(false);
  });

  it("only trusts the first TMDB studio with a logo whose name starts as typed", () => {
    const hits = rankCreators(
      "warner",
      {
        ...none,
        studios: [
          { id: "72813", name: "ware\\ner", logoUrl: null, country: null },
          { id: "128", name: "Time Warner", logoUrl: "logo", country: "US" },
          {
            id: "4811",
            name: "Warner Premiere",
            logoUrl: "logo",
            country: "US",
          },
          {
            id: "45801",
            name: "Warner Classics",
            logoUrl: null,
            country: null,
          },
          { id: "17", name: "Warner Bros.", logoUrl: "logo", country: "US" },
        ],
      },
      "all",
    );

    expect(hits.filter((h) => h.strong).map((h) => h.name)).toEqual([
      "Warner Premiere",
    ]);
  });

  it("drops franchises with fewer than two games from the strong matches", () => {
    const hits = rankCreators(
      "mario",
      {
        ...none,
        franchises: [
          { id: "845", name: "Mario", gameCount: 950, coverUrls: ["odyssey"] },
          { id: "2685", name: "Mario Kart", gameCount: 6, coverUrls: [] },
          { id: "24", name: "Mario Bros.", gameCount: 0, coverUrls: [] },
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual(["Mario", "Mario Kart", "Mario Bros. (weak)"]);
    expect(hits[0].covers).toEqual(["odyssey"]);
  });

  it("puts an exact name first, then people, then studios, leaving small ones out", () => {
    const hits = rankCreators(
      "nintendo",
      {
        ...none,
        people: [person("1", "Nintendo Fan", 2)],
        gameCompanies: [
          {
            id: "421",
            name: "Nintendo EAD",
            logoUrl: null,
            country: "JP",
            developed: 149,
            published: 0,
          },
          {
            id: "9",
            name: "Nintendo Fan Club",
            logoUrl: null,
            country: null,
            developed: 4,
            published: 0,
          },
          {
            id: "70",
            name: "Nintendo",
            logoUrl: "logo",
            country: "JP",
            developed: 674,
            published: 2920,
          },
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual([
      "Nintendo",
      "Nintendo Fan",
      "Nintendo EAD",
      "Nintendo Fan Club (weak)",
    ]);
    expect(hits[0]).toMatchObject({ developer: true, publisher: true });
    expect(hits[2]).toMatchObject({ developer: true, publisher: false });
  });

  it("keeps two strong matches per source and kind", () => {
    const hits = rankCreators(
      "smith",
      {
        ...none,
        people: [
          person("1", "Will Smith", 9),
          person("2", "Maggie Smith", 7),
          person("3", "Kevin Smith", 5),
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual(["Will Smith", "Maggie Smith"]);
  });

  it("lists more people, and only people, when searching for people", () => {
    const hits = rankCreators(
      "smith",
      {
        ...none,
        people: [
          person("1", "Will Smith", 9),
          person("2", "Maggie Smith", 7),
          person("3", "Kevin Smith", 0.4),
        ],
        authors: [author("OL2A", "Zadie Smith", 140)],
        franchises: [
          { id: "9", name: "Smith Saga", gameCount: 4, coverUrls: [] },
        ],
      },
      "people",
    );

    expect(names(hits)).toEqual([
      "Will Smith",
      "Maggie Smith",
      "Zadie Smith",
      "Kevin Smith (weak)",
    ]);
  });

  it("shows a franchise before a studio", () => {
    const hits = rankCreators(
      "zelda",
      {
        ...none,
        gameCompanies: [
          {
            id: "1",
            name: "Zelda Studio",
            logoUrl: null,
            country: null,
            developed: 12,
            published: 0,
          },
        ],
        franchises: [
          {
            id: "596",
            name: "The Legend of Zelda",
            gameCount: 170,
            coverUrls: [],
          },
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual(["The Legend of Zelda", "Zelda Studio"]);
  });

  it("doesn't trust an author whose name doesn't hold the words typed", () => {
    const hits = rankCreators(
      "pixar",
      {
        ...none,
        authors: [
          author("OL1A", "Pixar Animation Studios", 300),
          author("OL2A", "Disney Enterprises", 900),
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual([
      "Pixar Animation Studios",
      "Disney Enterprises (weak)",
    ]);
  });

  it("finds an artist, the one with most releases first, and keeps namesakes weak (MUS-33)", () => {
    const artist = (id: string, name: string, releaseGroupCount: number) => ({
      id,
      name,
      releaseGroupCount,
      score: null,
      topReleaseGroup: releaseGroupCount > 1 ? "Discovery" : null,
    });
    const hits = rankCreators(
      "daft punk",
      {
        ...none,
        artists: [
          artist("dp", "Daft Punk", 120),
          artist("tribute", "Daft Punk Tribute Band", 2),
        ],
      },
      "people",
    );

    expect(names(hits)).toEqual(["Daft Punk", "Daft Punk Tribute Band (weak)"]);
    expect(hits[0]).toMatchObject({
      source: "musicbrainz",
      kind: "PERSON",
      knownFor: ["Discovery"],
    });
  });

  it("trusts the live API's score for an artist it can't count releases of", () => {
    const fromApi = (id: string, name: string, score: number) => ({
      id,
      name,
      releaseGroupCount: null,
      score,
      topReleaseGroup: null,
    });
    const hits = rankCreators(
      "justice",
      {
        ...none,
        artists: [
          fromApi("j", "Justice", 100),
          fromApi("jl", "Justice League", 70),
        ],
      },
      "all",
    );

    expect(names(hits)).toEqual(["Justice", "Justice League (weak)"]);
    expect(hits[0].knownFor).toEqual([]);
  });
});
