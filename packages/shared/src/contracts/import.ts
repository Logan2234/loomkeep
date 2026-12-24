import type { BookStatus, GameStatus, MediaType } from "../enums";

export type ImportSource =
  | "tvtime"
  | "trakt"
  | "letterboxd"
  | "imdb"
  | "myanimelist"
  | "anilist"
  | "simkl"
  | "tmdb"
  | "kitsu"
  | "steam"
  | "storygraph"
  | "goodreads"
  | "babelio"
  | "librarything"
  | "bookwyrm"
  | "opml"
  | "spotify"
  | "serializd"
  | "lastfm"
  | "rateyourmusic"
  | "discogs"
  | "listenbrainz"
  | "hardcover"
  | "calibre"
  | "libib"
  | "boardgamegeek"
  | "csv";

/** Each source's own name, for text the API writes (a finished-import alert). */
export const IMPORT_SOURCE_NAMES: Record<ImportSource, string> = {
  tvtime: "TV Time",
  trakt: "Trakt",
  letterboxd: "Letterboxd",
  imdb: "IMDb",
  myanimelist: "MyAnimeList",
  anilist: "AniList",
  simkl: "Simkl",
  tmdb: "TMDB",
  kitsu: "Kitsu",
  steam: "Steam",
  storygraph: "The StoryGraph",
  goodreads: "Goodreads",
  babelio: "Babelio",
  librarything: "LibraryThing",
  bookwyrm: "Bookwyrm",
  opml: "OPML",
  spotify: "Spotify",
  serializd: "Serializd",
  lastfm: "Last.fm",
  rateyourmusic: "RateYourMusic",
  discogs: "Discogs",
  listenbrainz: "ListenBrainz",
  hardcover: "Hardcover",
  calibre: "Calibre",
  libib: "Libib",
  boardgamegeek: "BoardGameGeek",
  csv: "CSV",
};

export type ImportReportTileId =
  | BookStatus
  | GameStatus
  | "books"
  | "games"
  | "albums"
  | "podcasts"
  | "series"
  | "movies"
  | "episodes"
  | "playtime"
  /** Dated album listens written (ListenBrainz). */
  | "listens"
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
