import { CastMemberResponseDto } from "./cast-member-response.dto";
import { CreatorRefResponseDto } from "./creator-ref-response.dto";
import { MediaSummaryResponseDto } from "./media-summary-response.dto";
import { RatingResponseDto } from "./rating-response.dto";
import { WatchProvidersResponseDto } from "./watch-providers-response.dto";

/** Rich, non-persisted extras for the media detail page (fetched live). */
export class MediaExtrasResponseDto {
  watchProviders!: WatchProvidersResponseDto;
  cast!: CastMemberResponseDto[];

  /** Similar / recommended titles, linkable to their own media page. */
  similar!: MediaSummaryResponseDto[];

  /** Community/critic scores (TMDB always; IMDb/RT/Metacritic via OMDb). */
  ratings!: RatingResponseDto[];

  /** Backdrop gallery for the lightbox carousel. */
  images!: string[];

  /** Marketing tagline, when TMDB has one. */
  tagline!: string | null;

  /** Director(s) for a movie, creator(s)/showrunner(s) for a series. */
  directors!: string[];

  /** The same people as `directors`, linkable to their page. */
  directorRefs!: CreatorRefResponseDto[];

  /** Production companies. */
  productionCompanyRefs!: CreatorRefResponseDto[];

  /** Original network(s) of a series. */
  networkRefs!: CreatorRefResponseDto[];

  /** YouTube video id for a trailer, when the source lists one. */
  trailerVideoId!: string | null;

  /**
   * Official age certification (e.g. "12", "PG-13"), when known — distinct
   * from `isAdult`, which only flags pornographic content.
   */
  contentRating!: string | null;
}
