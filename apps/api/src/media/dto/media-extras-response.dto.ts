import { CastMemberResponseDto } from "./cast-member-response.dto";
import { CreatorRefResponseDto } from "./creator-ref-response.dto";
import { ExternalLinkResponseDto } from "./external-link-response.dto";
import { MediaSummaryResponseDto } from "./media-summary-response.dto";
import { RatingResponseDto } from "./rating-response.dto";
import { WatchProvidersResponseDto } from "./watch-providers-response.dto";

/** Rich, non-persisted extras for the media detail page (fetched live). */
export class MediaExtrasResponseDto {
  watchProviders!: WatchProvidersResponseDto;
  cast!: CastMemberResponseDto[];

  /** Similar / recommended titles, linkable to their own media page. */
  similar!: MediaSummaryResponseDto[];

  /** Community/critic scores (TMDB/AniList always; IMDb/RT/Metacritic via OMDb). */
  ratings!: RatingResponseDto[];

  /**
   * Backdrop gallery for the lightbox carousel (TMDB only — AniList exposes no
   * screenshot gallery beyond the poster/banner already shown on the page).
   */
  images!: string[];

  /** Marketing tagline, when the source has one (TMDB only). */
  tagline!: string | null;

  /**
   * Director(s) for a movie, creator(s)/showrunner(s) for a series (TMDB), or
   * the credited director(s) (AniList staff).
   */
  directors!: string[];

  /** The same people as `directors`, linkable to their page. */
  directorRefs!: CreatorRefResponseDto[];

  /** Production companies (TMDB only). */
  productionCompanyRefs!: CreatorRefResponseDto[];

  /** Original network(s) of a series (TMDB only). */
  networkRefs!: CreatorRefResponseDto[];

  /** YouTube video id for a trailer, when the source lists one. */
  trailerVideoId!: string | null;

  /**
   * Official age certification (e.g. "12", "PG-13"), when known — distinct
   * from `isAdult`, which only flags pornographic content (TMDB only; AniList
   * has no equivalent).
   */
  contentRating!: string | null;

  /** Animation studio(s) credited as main studio (AniList only). */
  studios!: string[];

  /** The same studios as `studios`, linkable to their page. */
  studioRefs!: CreatorRefResponseDto[];

  /** Release format, e.g. "TV", "MOVIE", "OVA", "ONA", "SPECIAL" (AniList only). */
  format!: string | null;

  /** Airing season — "WINTER" | "SPRING" | "SUMMER" | "FALL" (AniList only). */
  season!: string | null;

  /** Prequels/sequels and other related anime entries (AniList only). */
  relations!: MediaSummaryResponseDto[];

  /** Official/external links (AniList only). */
  externalLinks!: ExternalLinkResponseDto[];

  /** Descriptive tags, spoiler tags excluded (AniList only). */
  tags!: string[];
}
