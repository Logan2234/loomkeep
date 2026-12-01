/**
 * Raw CSV text extracted from a TV Time GDPR export, one field per relevant
 * file. The server builds this by unzipping the uploaded archive. Every field
 * is optional at this layer: the parser degrades gracefully when one is absent
 * (e.g. no rewatch file → no rewatches); required-file validation happens
 * upstream, right after unzipping.
 */
export interface TvTimeImportFiles {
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
