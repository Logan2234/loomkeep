import type { MediaType } from "@loomkeep/shared/enums";

export class VideoTypeSplitResponseDto {
  type!: MediaType;
  count!: number;
  minutes!: number;
}

export class VideoFilmExtremeResponseDto {
  title!: string;
  minutes!: number;
  href!: string;
}

export class VideoGenreCountResponseDto {
  genre!: string;
  count!: number;
}

/** Where the films and series someone watched come from (CAT-01). */
export class VideoCountryResponseDto {
  /** ISO 3166-1 alpha-2, as TMDB names it ("FR", "KR"). */
  country!: string;

  /** Distinct films and series. A co-production counts for each country. */
  titles!: number;

  /** Watch time, rewatches included. */
  minutes!: number;
}

export class VideoStatsResponseDto {
  totalMinutes!: number;

  /** Episode viewings, rewatches included, specials excluded. */
  episodesWatched!: number;

  /** Distinct episodes among `episodesWatched` — the difference is rewatches. */
  uniqueEpisodesWatched!: number;
  seasonsCompleted!: number;

  /** Movie/series/anime split, by count and by minutes (for a count↔time toggle). */
  typeSplit!: VideoTypeSplitResponseDto[];
  avgEpisodeRuntimeMin!: number | null;

  /** Only among movies with a known runtime; null when none do. */
  longestFilm!: VideoFilmExtremeResponseDto | null;
  shortestFilm!: VideoFilmExtremeResponseDto | null;

  /** Full ranked list, weighted by viewings — the front caps the display. */
  genres!: VideoGenreCountResponseDto[];

  /** WATCHING series/anime untouched 30-180 days. */
  pausedCount!: number;

  /** WATCHING series/anime untouched 180+ days. */
  ghostCount!: number;

  /** Most episode-watch events within any rolling 24h window. */
  longestBingeCount!: number;

  /** Completed movie rewatches beyond each movie's first completion. */
  moviesRewatchedCount!: number;

  /** Every country of origin, most titles first. */
  countries!: VideoCountryResponseDto[];
}
