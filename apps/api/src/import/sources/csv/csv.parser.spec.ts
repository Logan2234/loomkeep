import { ErrorCode } from "@loomkeep/shared/catalog";
import { describe, expect, it } from "vitest";
import { AppException } from "../../../common/app.exception";
import { parseImportCsv } from "./csv.parser";

function failure(text: string) {
  try {
    parseImportCsv(text);
  } catch (error) {
    if (error instanceof AppException) {
      return { code: error.code, params: error.params };
    }

    throw error;
  }

  throw new Error("Expected the file to be refused");
}

describe("parseImportCsv", () => {
  it("reads every kind of work, its ids, dates and notes", () => {
    const rows = parseImportCsv(
      [
        "type,title,year,creator,imdb_id,tmdb_id,igdb_id,isbn,musicbrainz_id,status,rating,started_at,finished_at,private_note,review,list",
        "movie,Heat,1995,Michael Mann,tt0113277,,,,,completed,9.5,,2024-03-02,Seen twice,A classic,Crime",
        "series,The Wire,,,,1438,,,,in_progress,,2024-01-10,,,,",
        "game,Hades,2020,,,,113112,,,dropped,7,,,,,",
        "book,Dune,1965,Frank Herbert,,,,978-0-441-17271-9,,planned,,,,,,",
        "album,Kid A,2000,Radiohead,,,,,0d7d8a19-5b2e-3a0a-8ce7-9f8a6c5f2d66,completed,10,,,,,",
      ].join("\n"),
    );

    expect(rows.map((row) => [row.line, row.kind, row.status])).toEqual([
      [2, "movie", "completed"],
      [3, "series", "in_progress"],
      [4, "game", "dropped"],
      [5, "book", "planned"],
      [6, "album", "completed"],
    ]);
    expect(rows[0]).toMatchObject({
      year: 1995,
      creator: "Michael Mann",
      imdbId: "tt0113277",
      rating: 9.5,
      finishedAt: "2024-03-02T00:00:00.000Z",
      privateNote: "Seen twice",
      review: "A classic",
      list: "Crime",
    });
    expect(rows[1].tmdbId).toBe("1438");
    expect(rows[2].igdbId).toBe("113112");
    expect(rows[3].isbn).toBe("9780441172719");
    expect(rows[4].musicbrainzId).toBe("0d7d8a19-5b2e-3a0a-8ce7-9f8a6c5f2d66");
  });

  it("reads a French spreadsheet: semicolons, a BOM, headers in any case", () => {
    const [row] = parseImportCsv(
      "﻿Type;Title;Rating;Started At\r\nMovie;Amélie;8,5;2023-05-01\r\n",
    );

    expect(row).toMatchObject({
      kind: "movie",
      title: "Amélie",
      rating: 8.5,
      startedAt: "2023-05-01T00:00:00.000Z",
    });
  });

  it("takes a rated or finished row without status as completed", () => {
    const rows = parseImportCsv(
      "type,title,rating,finished_at\nmovie,A,6,\nmovie,B,,2020-01-01\nmovie,C,,\n",
    );

    expect(rows.map((row) => row.status)).toEqual([
      "completed",
      "completed",
      "planned",
    ]);
  });

  it("skips blank lines", () => {
    expect(parseImportCsv("type,title\n\nbook,Dune\n,\n")).toHaveLength(1);
  });

  it("refuses a file without the type or title column", () => {
    expect(failure("title,year\nDune,1965")).toEqual({
      code: ErrorCode.ImportCsvMissingColumn,
      params: { column: "type" },
    });
  });

  it.each([
    ["type,title\npodcast,Serial", "type", "podcast"],
    ["type,title\nmovie,", "title", ""],
    ["type,title,rating\nmovie,Heat,11", "rating", "11"],
    ["type,title,rating\nmovie,Heat,7.3", "rating", "7.3"],
    [
      "type,title,finished_at\nmovie,Heat,02/03/2024",
      "finished_at",
      "02/03/2024",
    ],
    [
      "type,title,finished_at\nmovie,Heat,2024-02-31",
      "finished_at",
      "2024-02-31",
    ],
    ["type,title,status\nalbum,Kid A,in_progress", "status", "in_progress"],
    ["type,title,status\nmovie,Heat,watched", "status", "watched"],
    ["type,title,imdb_id\nmovie,Heat,113277", "imdb_id", "113277"],
    ["type,title,isbn\nbook,Dune,12345", "isbn", "12345"],
  ])("stops on the line of an unreadable value: %s", (text, column, value) => {
    expect(failure(text)).toEqual({
      code: ErrorCode.ImportCsvInvalidValue,
      params: { line: 2, column, value },
    });
  });
});
