/**
 * Canonical parse model for **media** import sources: each parses its own
 * export format down to this shape of shows + movies, which the source's
 * `buildPlan`/`commit` then resolve and write. Books and games have their own,
 * simpler parse models.
 */

import type { EntryStatus, MediaOwnershipStatus } from "@loomkeep/shared/enums";
import type { ImportMatchResponseDto } from "./dto/import-match-response.dto";

/** External identifiers a source may expose for a title (any subset). */
type ExternalIdMap = {
  tvdb?: string;
  tmdb?: string;
  imdb?: string;
  anilist?: string;
};

/** One distinct watched episode of a show, rewatches folded into the count. */
interface ImportWatchedEpisode {
  season: number;
  episode: number;
  /** Approximate: sources store record-creation time, not real watch time. */
  watchedAt: Date | null;
  /** Base watch + rewatches. Always >= 1. */
  totalWatches: number;
  /**
   * Per-episode 1-10 rating, for sources that rate episodes individually
   * (IMDb, Trakt, TV Time). Written as a Review targeting the episode, not
   * the show.
   */
  rating?: number | null;
}

export interface ImportShow {
  title: string;
  externalIds: ExternalIdMap;
  /**
   * The catalogue match, when the source settled it itself (an AniList list,
   * whose ids are the catalogue's; an IMDb id looked up while loading): taken
   * as is. `null` means the source looked and found nothing, so no title
   * search second-guesses an exact id. Absent: resolved by the plan.
   */
  match?: ImportMatchResponseDto | null;
  /**
   * With a `null` match: the catalogue didn't answer, so the title may well
   * exist, and the plan says so.
   */
  lookupFailed?: boolean;
  /** Distinct watched episodes; empty means the show is only on the watchlist. */
  episodes: ImportWatchedEpisode[];
  /** The source's own 1-10 rating, when it has one. */
  rating?: number | null;
  /** Review body written with the rating; dropped without one. */
  review?: string | null;
  /** Per-season 1-10 ratings, written as Reviews targeting the season. */
  seasonRatings?: { season: number; rating: number }[];
  /**
   * Ratings of episodes outside `episodes`: rated but never watched (Trakt
   * allows it). Written as the episode's Review, without recording a watch.
   */
  episodeRatings?: { season: number; episode: number; rating: number }[];
  /** Marked as a favorite on the source. */
  favorite?: boolean;
  /** Explicit source status, for sources which expose one. */
  status?: EntryStatus;
  /** Source-level dates, distinct from per-episode watch dates. */
  startedAt?: Date | null;
  finishedAt?: Date | null;
  /** Private source note, if the source exports one. */
  notes?: string | null;
  /**
   * Completed with no episode listed means every aired episode was seen (a
   * CSV row): each gets one undated watch, as the starter deck does.
   */
  watchAllAired?: boolean;
  /** When the user added it on the source — becomes the entry's creation date. */
  addedAt?: Date | null;
  /** Ownership metadata when the source has a meaningful equivalent. */
  ownershipStatus?: MediaOwnershipStatus;
  ownershipSource?: string | null;
}

export interface ImportMovie {
  title: string;
  year: number | null;
  /** true → watched (COMPLETED); false → watchlist (PLANNED). */
  watched: boolean;
  /** Explicit source status, overriding `watched` (a film dropped midway). */
  status?: EntryStatus;
  /** Earliest watch, null when unwatched or the source has no per-movie watch date. */
  watchedAt: Date | null;
  /** Extra watch dates beyond `watchedAt` (rewatches), oldest first. Empty when the source has no rewatch signal. */
  rewatchedAt: Date[];
  /** The source's own 1-10 rating, when it has one. */
  rating?: number | null;
  /** Marked as a favorite on the source. */
  favorite?: boolean;
  /** Private source note, if the source exports one. */
  notes?: string | null;
  /** Review body the source exports, written as the Review's text. */
  review?: string | null;
  /** When the user added it on the source — becomes the entry's creation date. */
  addedAt?: Date | null;
  externalIds: ExternalIdMap;
  /** Same contract as {@link ImportShow.match}. */
  match?: ImportMatchResponseDto | null;
  /** Same contract as {@link ImportShow.lookupFailed}. */
  lookupFailed?: boolean;
}

/**
 * A film inside an exported list. Deliberately the subset of
 * {@link ImportMovie} the matcher needs, so a list film resolves through the
 * exact same path — and shares its plan key when the film is also tracked.
 */
export interface ImportListFilm {
  title: string;
  year: number | null;
  externalIds: ExternalIdMap;
  /**
   * Which catalogue path resolves it. IMDb lists mix films and series, and a
   * series looked up as a film resolves to nothing. Absent means film.
   */
  type?: "MOVIE" | "SERIES";
  /** The user's note on this entry of the list, kept as the list item's note. */
  note?: string | null;
  /** Same contract as {@link ImportShow.match}. */
  match?: ImportMatchResponseDto | null;
  /** Same contract as {@link ImportShow.lookupFailed}. */
  lookupFailed?: boolean;
}

/**
 * One custom list the source exports (Letterboxd `lists/`, IMDb lists). It
 * becomes a collection in the export's order: neither source says whether a
 * list is ranked.
 */
export interface ImportList {
  name: string;
  description: string | null;
  items: ImportListFilm[];
}

export interface ParsedImport {
  shows: ImportShow[];
  movies: ImportMovie[];
  /** Custom lists, when the source exports any. */
  lists?: ImportList[];
  /**
   * Rows the source could place nowhere (an IMDb episode TMDB does not know),
   * counted as unresolved in the plan since there is no item to show them on.
   */
  unplaced?: number;
  /** How many of `unplaced` are down to the catalogue not answering. */
  unplacedByOutage?: number;
}
