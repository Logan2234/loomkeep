import { ErrorCode } from "@loomkeep/shared/catalog";
import { RATING_STEP } from "@loomkeep/shared/contracts";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import { parseCsv } from "../../../common/csv.util";
import { earlierOf, parseDateOrNull } from "../../import-date.util";
import type { ImportFile } from "../../import-files.util";
import { parseYear } from "../../import-values.util";
import type { ImportMovie, ImportShow } from "../../media-import-model";

/**
 * TMDB's CSV exports: the ratings, the watchlist and the favorites, taken
 * together in one run. All three have the same columns:
 *
 * `TMDb ID, IMDb ID, Type, Name, Release Date, Season Number, Episode Number,
 * Rating, Your Rating, Date Rated`
 *
 * so only the file name tells a watchlist from favorites. `Rating` is TMDB's
 * own average, deliberately unused.
 */

type FileKind = "ratings" | "watchlist" | "favorites";
type TitleKind = "movie" | "series";

/** What the files, taken together, say of one title. */
interface TmdbTitle {
  kind: TitleKind;
  tmdbId: string;
  imdbId: string | null;
  name: string;
  year: number | null;
  rating: number | null;
  favorite: boolean;
  onWatchlist: boolean;
  addedAt: Date | null;
}

export interface TmdbExport {
  movies: ImportMovie[];
  shows: ImportShow[];
  /** Rated episodes and seasons, left out. */
  unplaced: number;
}

export function parseTmdbExport(files: ImportFile[]): TmdbExport {
  const titles = new Map<string, TmdbTitle>();
  let unplaced = 0;

  for (const file of files) {
    const rows = parseCsv(file.text);
    // An empty list exports as its header alone.
    if (rows.length === 0) continue;

    if (!("TMDb ID" in rows[0]) || !("Type" in rows[0])) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportMalformedExport,
      );
    }

    const fileKind = kindOfFile(file.name, rows);

    rows.forEach((row, index) => {
      // Nothing documents whether an episode's `TMDb ID` is its own or its
      // series', and the wrong reading would rate another show.
      if (row["Season Number"]?.trim() || row["Episode Number"]?.trim()) {
        unplaced++;
        return;
      }

      const line = index + 2;
      const kind = titleKind(row.Type);
      if (!kind) throw invalid(line, "Type", row.Type);
      const tmdbId = row["TMDb ID"].trim();
      // The id ends up in a TMDB URL: digits only.
      if (!/^\d+$/.test(tmdbId)) throw invalid(line, "TMDb ID", tmdbId);

      const imdbId = row["IMDb ID"]?.trim();
      merge(titles, {
        kind,
        tmdbId,
        imdbId: imdbId || null,
        name: row.Name?.trim() || `TMDB ${tmdbId}`,
        year: parseYear(row["Release Date"]),
        rating: parseRating(row["Your Rating"], line),
        favorite: fileKind === "favorites",
        onWatchlist: fileKind === "watchlist",
        addedAt: parseDateOrNull(row["Date Rated"]?.trim()),
      });
    });
  }

  const all = [...titles.values()];
  return {
    movies: all.filter(({ kind }) => kind === "movie").map(toMovie),
    shows: all.filter(({ kind }) => kind === "series").map(toShow),
    unplaced,
  };
}

/**
 * A file with no telling name is read as the ratings when every row has one;
 * otherwise nothing says whether its titles were seen, and a wrong guess
 * would fill the library with films never watched.
 */
function kindOfFile(
  name: string | null,
  rows: Record<string, string>[],
): FileKind {
  if (/watch[\s_-]*list/i.test(name ?? "")) return "watchlist";
  if (/favou?rite/i.test(name ?? "")) return "favorites";
  if (rows.every((row) => row["Your Rating"]?.trim())) return "ratings";

  throw new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.ImportTmdbUnknownFile,
    { file: name ?? "CSV" },
  );
}

function titleKind(raw: string): TitleKind | null {
  const type = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (type === "movie") return "movie";

  if (["tv", "tvshow", "tvseries", "show", "series"].includes(type)) {
    return "series";
  }

  return null;
}

/** Stops the import on a row it can't read: the review would not show it missing. */
function invalid(line: number, column: string, value: string): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.ImportCsvInvalidValue,
    { line, column, value },
  );
}

/** TMDB rates out of 10, in half points like Loomkeep. */
function parseRating(raw: string | undefined, line: number): number | null {
  const value = raw?.trim();
  if (!value) return null;
  const rating = Number(value);

  if (!(rating >= 0 && rating <= 10)) {
    throw invalid(line, "Your Rating", value);
  }

  // TMDB's lowest rating is 0.5: a 0 is a title left unrated.
  return Math.round(rating / RATING_STEP) * RATING_STEP || null;
}

function merge(titles: Map<string, TmdbTitle>, title: TmdbTitle): void {
  const key = `${title.kind}:${title.tmdbId}`;
  const existing = titles.get(key);

  if (!existing) {
    titles.set(key, title);
    return;
  }

  existing.imdbId ??= title.imdbId;
  existing.rating ??= title.rating;
  existing.favorite ||= title.favorite;
  existing.onWatchlist ||= title.onWatchlist;
  existing.addedAt = earlierOf(existing.addedAt, title.addedAt);
}

/**
 * TMDB has no "watched" status. A rating is proof enough; a favorite is too,
 * unless the user also keeps it among the titles to watch.
 */
function isSeen({ rating, favorite, onWatchlist }: TmdbTitle): boolean {
  return rating !== null || (favorite && !onWatchlist);
}

function toMovie(title: TmdbTitle): ImportMovie {
  return {
    ...commonFields(title),
    year: title.year,
    watched: isSeen(title),
    // `Date Rated` dates the rating, not the viewing.
    watchedAt: null,
    rewatchedAt: [],
  };
}

function toShow(title: TmdbTitle): ImportShow {
  return {
    ...commonFields(title),
    // Rating a series says nothing about how far the user got.
    episodes: [],
    status: isSeen(title) ? "WATCHING" : "PLANNED",
  };
}

function commonFields(title: TmdbTitle) {
  return {
    title: title.name,
    externalIds: {
      tmdb: title.tmdbId,
      ...(title.imdbId && { imdb: title.imdbId }),
    },
    rating: title.rating,
    favorite: title.favorite,
    addedAt: title.addedAt,
  };
}
