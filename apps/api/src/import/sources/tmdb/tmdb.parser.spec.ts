import { ErrorCode } from "@loomkeep/shared/catalog";
import { parseTmdbExport } from "./tmdb.parser";

const HEADER =
  "TMDb ID,IMDb ID,Type,Name,Release Date,Season Number,Episode Number,Rating,Your Rating,Date Rated";

const file = (name: string | null, ...rows: string[]) => ({
  name,
  text: [HEADER, ...rows].join("\n"),
});

const HEAT = "949,tt0113277,movie,Heat,1995-12-15,,,7.9,8.5,2026-01-02";
const HEAT_UNRATED = "949,tt0113277,movie,Heat,1995-12-15,,,7.9,,2025-01-02";
const BREAKING_BAD = "1396,tt0903747,tv,Breaking Bad,2008-01-20,,,8.9,10,";
const BREAKING_BAD_UNRATED = "1396,,tv,Breaking Bad,2008-01-20,,,8.9,,";
const OZYMANDIAS = "62161,,tv,Ozymandias,2013-09-15,5,14,9.4,10,2026-01-02";

describe("parseTmdbExport", () => {
  it("reads a rated film as watched, with no viewing date", () => {
    const { movies } = parseTmdbExport([file("ratings.csv", HEAT)]);

    expect(movies).toEqual([
      {
        title: "Heat",
        year: 1995,
        externalIds: { tmdb: "949", imdb: "tt0113277" },
        rating: 8.5,
        favorite: false,
        watched: true,
        watchedAt: null,
        rewatchedAt: [],
        addedAt: new Date("2026-01-02"),
      },
    ]);
  });

  it("reads a rated series as being watched", () => {
    const { shows } = parseTmdbExport([file("ratings.csv", BREAKING_BAD)]);

    expect(shows).toMatchObject([
      { title: "Breaking Bad", rating: 10, status: "WATCHING", episodes: [] },
    ]);
  });

  it("reads the watchlist as still to watch", () => {
    const { movies, shows } = parseTmdbExport([
      file("my_watchlist.csv", HEAT_UNRATED, BREAKING_BAD_UNRATED),
    ]);

    expect(movies[0]).toMatchObject({ watched: false, favorite: false });
    expect(shows[0]).toMatchObject({ status: "PLANNED", favorite: false });
  });

  it.each(["favorites.csv", "Favourite movies.csv"])(
    "reads %s as favorites already seen",
    (name) => {
      const { movies } = parseTmdbExport([file(name, HEAT_UNRATED)]);

      expect(movies[0]).toMatchObject({ watched: true, favorite: true });
    },
  );

  it("keeps an unrated favorite of the watchlist to watch", () => {
    const { movies } = parseTmdbExport([
      file("favorites.csv", HEAT_UNRATED),
      file("watchlist.csv", HEAT_UNRATED),
    ]);

    expect(movies).toHaveLength(1);
    expect(movies[0]).toMatchObject({ watched: false, favorite: true });
  });

  it("folds a title's rows into one, with its earliest date", () => {
    const { movies } = parseTmdbExport([
      file("ratings.csv", HEAT),
      file("watchlist.csv", HEAT_UNRATED),
    ]);

    expect(movies).toHaveLength(1);
    expect(movies[0]).toMatchObject({
      watched: true,
      rating: 8.5,
      addedAt: new Date("2025-01-02"),
    });
  });

  it("keeps a film and a series of the same TMDB number apart", () => {
    const { movies, shows } = parseTmdbExport([
      file("ratings.csv", BREAKING_BAD, "1396,,movie,Mirror,1975-03-07,,,8,9,"),
    ]);

    expect(movies.map((movie) => movie.title)).toEqual(["Mirror"]);
    expect(shows.map((show) => show.title)).toEqual(["Breaking Bad"]);
  });

  it("leaves out and counts rated episodes", () => {
    expect(parseTmdbExport([file("ratings.csv", OZYMANDIAS)])).toEqual({
      movies: [],
      shows: [],
      unplaced: 1,
    });
  });

  it.each([
    ["1,,person,Someone,,,,5,5,", "Type", "person"],
    ["../account,,movie,Nope,,,,5,5,", "TMDb ID", "../account"],
    // A rating out of 100 must not vanish.
    ["1,,movie,Other,2000-01-01,,,70,85,", "Your Rating", "85"],
  ])("stops on the line it can't read: %s", (row, column, value) => {
    expect(() => parseTmdbExport([file("ratings.csv", HEAT, row)])).toThrow(
      expect.objectContaining({
        code: ErrorCode.ImportCsvInvalidValue,
        params: { line: 3, column, value },
      }) as Error,
    );
  });

  it("takes a fully rated file for the ratings whatever its name", () => {
    const { movies } = parseTmdbExport([file("export.csv", HEAT)]);

    expect(movies[0]).toMatchObject({ watched: true, favorite: false });
  });

  it("asks for a name rather than guess what an unrated file holds", () => {
    expect(() =>
      parseTmdbExport([file("export.csv", HEAT, BREAKING_BAD_UNRATED)]),
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.ImportTmdbUnknownFile,
        params: { file: "export.csv" },
      }) as Error,
    );
  });

  it("refuses a CSV that isn't TMDB's, and accepts an empty list", () => {
    expect(() =>
      parseTmdbExport([{ name: "ratings.csv", text: "Const,Title\ntt1,Heat" }]),
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.ImportMalformedExport,
      }) as Error,
    );
    expect(parseTmdbExport([file("whatever.csv")])).toEqual({
      movies: [],
      shows: [],
      unplaced: 0,
    });
  });
});
