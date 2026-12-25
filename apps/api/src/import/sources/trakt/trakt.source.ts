import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import { MediaItemService } from "../../../media/media-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import { ImportReviewWriter } from "../../import-review.writer";
import type { ParsedImport } from "../../media-import-model";
import { readZipEntriesMatching } from "../../zip";
import { MediaImportSource } from "../media/media-import.source";
import { MediaMatchResolver } from "../media/media-match-resolver";
import type {
  TraktEpisodeRatingEntry,
  TraktFavoriteEntry,
  TraktHistoryEntry,
  TraktMovieRatingEntry,
  TraktSeasonRatingEntry,
  TraktShowRatingEntry,
  TraktWatchlistEntry,
} from "./trakt-export.types";
import {
  buildImportMovies,
  buildImportShows,
  type TraktShowRatings,
} from "./trakt.parser";

const WATCHLIST_FILE = "lists-watchlist.json";
const FAVORITES_FILE = "lists-favorites.json";
const MOVIE_RATINGS_FILE = "ratings-movies.json";
const SHOW_RATINGS_FILE = "ratings-shows.json";
const SEASON_RATINGS_FILE = "ratings-seasons.json";
const EPISODE_RATINGS_FILE = "ratings-episodes.json";

/**
 * Trakt's own account data export (`.zip` of many small JSON files, from
 * Settings → Data → Export on trakt.tv) — free-tier, unlike the live API
 * (whose Client ID now requires Trakt VIP to create, so that path isn't
 * viable). The export is fully parsed synchronously in {@link parseInput};
 * the shared resolve/plan/commit mechanics live in {@link MediaImportSource}.
 */
@Injectable()
export class TraktImportSource extends MediaImportSource<ParsedImport> {
  readonly id = "trakt";

  constructor(
    prisma: PrismaService,
    mediaItemService: MediaItemService,
    matchResolver: MediaMatchResolver,
    reviewWriter: ImportReviewWriter,
  ) {
    super(prisma, mediaItemService, matchResolver, reviewWriter);
  }

  parseInput(input: string): ParsedImport {
    const { history, watchlist, favorites, movieRatings, showRatings } =
      extractFiles(Buffer.from(input, "base64"));
    return {
      source: this.id,
      shows: buildImportShows(history, watchlist, favorites, showRatings),
      movies: buildImportMovies(history, watchlist, favorites, movieRatings),
    };
  }
}

/**
 * Decode + validate the archive and extract the watch-history parts + the
 * (optional) watchlist/favorites/ratings. Throws {@link AppException}
 * on a bad or incomplete archive.
 */
function extractFiles(input: Buffer): {
  history: TraktHistoryEntry[];
  watchlist: TraktWatchlistEntry[];
  favorites: TraktFavoriteEntry[];
  movieRatings: TraktMovieRatingEntry[];
  showRatings: TraktShowRatings;
} {
  if (input.length === 0) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveEmpty,
    );
  }

  let entries: Map<string, string>;

  try {
    entries = readZipEntriesMatching(
      input,
      (name) =>
        name.startsWith("watched-history") ||
        name === WATCHLIST_FILE ||
        name === FAVORITES_FILE ||
        name === MOVIE_RATINGS_FILE ||
        name === SHOW_RATINGS_FILE ||
        name === SEASON_RATINGS_FILE ||
        name === EPISODE_RATINGS_FILE,
    );
  } catch (error) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveUnreadable,
      undefined,
      error instanceof Error ? error.message : "Could not read the archive",
    );
  }

  // A small library gets the unsplit `watched-history.json`; a larger one is
  // paginated into `watched-history-1.json`, `-2.json`, etc. — either way,
  // every part starts with the same prefix.
  const historyFiles = [...entries.entries()].filter(([name]) =>
    name.startsWith("watched-history"),
  );

  if (historyFiles.length === 0) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveMissingFiles,
      undefined,
      "Missing required file(s) in the archive: watched-history.json (or watched-history-N.json)",
    );
  }

  try {
    const history = historyFiles.flatMap(
      ([, content]) => JSON.parse(content) as TraktHistoryEntry[],
    );
    return {
      history,
      watchlist: parseJsonEntry<TraktWatchlistEntry[]>(entries, WATCHLIST_FILE),
      favorites: parseJsonEntry<TraktFavoriteEntry[]>(entries, FAVORITES_FILE),
      movieRatings: parseJsonEntry<TraktMovieRatingEntry[]>(
        entries,
        MOVIE_RATINGS_FILE,
      ),
      showRatings: {
        shows: parseJsonEntry<TraktShowRatingEntry[]>(
          entries,
          SHOW_RATINGS_FILE,
        ),
        seasons: parseJsonEntry<TraktSeasonRatingEntry[]>(
          entries,
          SEASON_RATINGS_FILE,
        ),
        episodes: parseJsonEntry<TraktEpisodeRatingEntry[]>(
          entries,
          EPISODE_RATINGS_FILE,
        ),
      },
    };
  } catch {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveMalformed,
      undefined,
      "Could not read the archive — one of its JSON files is malformed",
    );
  }
}

/** Parses an optional JSON entry from the archive; `[]` when absent. */
function parseJsonEntry<T>(entries: Map<string, string>, name: string): T {
  const json = entries.get(name);
  return json ? (JSON.parse(json) as T) : ([] as T);
}
