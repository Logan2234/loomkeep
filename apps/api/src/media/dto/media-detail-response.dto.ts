import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { LibraryEntryResponseDto } from "./library-entry-response.dto";
import { MediaDetailSeasonResponseDto } from "./media-detail-season-response.dto";
import { MovieReleaseResponseDto } from "./movie-release-response.dto";

/**
 * Everything the unified media page (`/media/{type}/{id}`) needs in one call:
 * catalogue metadata (cached if persisted, else fetched live) + the current
 * user's library state. `entry` is null when the media is not in the library.
 */
export class MediaDetailResponseDto {
  source!: CatalogSource;
  sourceId!: string;
  type!: MediaType;
  title!: string;

  /** Always present here (may be null), unlike the optional field on MediaSummaryDto. */
  originalTitle!: string | null;
  year!: number | null;
  coverUrl!: string | null;
  isAdult!: boolean;
  overview!: string | null;
  backdropUrl!: string | null;
  genres!: string[];

  /** Raw airing status from TMDB (e.g. "Ended", "Returning Series"). */
  airingStatus!: string | null;
  releaseDate!: string | null;
  movieRelease!: MovieReleaseResponseDto | null;

  /** Normalised: the show has finished airing (no more episodes coming). */
  airingFinished!: boolean;

  /** Film length, or a series' average episode length; null if unknown. */
  runtimeMin!: number | null;
  seasons!: MediaDetailSeasonResponseDto[];

  /** Cached work id when a public discussion can exist; null for a live-only item. */
  commentTargetId!: string | null;
  entry!: LibraryEntryResponseDto | null;
}
