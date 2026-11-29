import type { BookStatus, GameStatus, MediaType } from "../enums";

// Every import source runs through one async job framework: `analyze`
// parses the export and resolves it against the catalogue into a reviewable
// {@link ImportPlan} (writing nothing);
// `commit` writes the user's decisions and returns an {@link ImportReport}.
// Both phases run in the background as an {@link ImportJobDto} the client polls.
// The wizard UI and the job controller are fully generic over these shapes: a
// new source only supplies its own parse/resolve/write, never its own DTOs.

export type ImportSource =
  | "tvtime"
  | "trakt"
  | "letterboxd"
  | "imdb"
  | "myanimelist"
  | "anilist"
  | "simkl"
  | "kitsu"
  | "steam"
  | "storygraph"
  | "goodreads"
  | "babelio"
  | "librarything"
  | "bookwyrm"
  | "opml"
  | "spotify"
  | "boardgamegeek";

/** Each source's own name, for text the API writes (a finished-import alert). */
export const IMPORT_SOURCE_NAMES: Record<ImportSource, string> = {
  tvtime: "TV Time",
  trakt: "Trakt",
  letterboxd: "Letterboxd",
  imdb: "IMDb",
  myanimelist: "MyAnimeList",
  anilist: "AniList",
  simkl: "Simkl",
  kitsu: "Kitsu",
  steam: "Steam",
  storygraph: "The StoryGraph",
  goodreads: "Goodreads",
  babelio: "Babelio",
  librarything: "LibraryThing",
  bookwyrm: "Bookwyrm",
  opml: "OPML",
  spotify: "Spotify",
  boardgamegeek: "BoardGameGeek",
};

export type ImportReportTileId =
  | BookStatus
  | GameStatus
  | "books"
  | "games"
  | "series"
  | "movies"
  | "episodes"
  | "playtime"
  | "lists"
  /** Films of imported lists left out past the list limit (LIST_LIMITS.items). */
  | "listItemsOverLimit"
  /** Selected, but the catalogue no longer knows it: nothing written. */
  | "notFound"
  /** Selected, but writing it failed: the rest of the import went on. */
  | "failed";

/** A catalogue target chosen manually for an unresolved item, at commit time. */
export interface ImportCommitOverride {
  source: string;
  sourceId: string;
  type?: MediaType;
}

// TV Time export parse structure (source-specific; consumed only by the TV Time
// source's parser). Kept here so the parser and its tests share one shape.

/**
 * Raw CSV text extracted from a TV Time GDPR export, one field per relevant
 * file. The server builds this by unzipping the uploaded archive. Every field
 * is optional at this layer: the parser degrades gracefully when one is absent
 * (e.g. no rewatch file → no rewatches); required-file validation happens
 * upstream, right after unzipping.
 */
export interface TvTimeImportFilesDto {
  /** `tracking-prod-records-v2.csv` — one row per watched episode (source of truth). */
  episodesCsv?: string;
  /** `tracking-prod-records.csv` — movies (watched vs watchlist) via the `type` column. */
  recordsCsv?: string;
  /** `rewatched_episode.csv` — per-episode rewatch counter (`cpt`). */
  rewatchedCsv?: string;
  /** `user_tv_show_data.csv` — show names + TVDB id + episodes-seen count (watchlist detection). */
  showsCsv?: string;
  /** `ratings-live-votes.csv` — the current movie (and episode) rating votes. */
  movieVotesCsv?: string;
  /** `ratings-v2-prod-votes.csv` — the previous generation of rating votes, movies and episodes. */
  votesV2Csv?: string;
  /** `ratings-3-prod-episode_votes.csv` — episode rating votes. */
  episodeVotesCsv?: string;
  /** `ratings-prod-episode_votes.csv` — the oldest generation of episode rating votes. */
  legacyEpisodeVotesCsv?: string;
  /** `lists-prod-lists.csv` — custom lists, plus the favorite-series/favorite-movies pseudo-lists. */
  listsCsv?: string;
}
