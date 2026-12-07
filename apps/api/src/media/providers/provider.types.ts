import type {
  CatalogSource,
  MediaSource,
  MediaType,
} from "@loomkeep/shared/enums";
import type { ProviderExternalId as GenericProviderExternalId } from "../../common/provider-external-id";
import type { CastDetailResponseDto } from "../dto/cast-detail-response.dto";
import type { MediaExtrasResponseDto } from "../dto/media-extras-response.dto";
import type { MediaSummaryResponseDto } from "../dto/media-summary-response.dto";

export type ProviderExternalId = GenericProviderExternalId<MediaSource>;

export interface ProviderEpisode {
  number: number;
  title: string | null;
  /** A calendar date ("2024-03-08"). */
  airDate: string | null;
  runtimeMin: number | null;
  overview: string | null;
  stillUrl: string | null;
  /** The source's own community score (TMDB, /10) and its vote count. */
  voteAverage: number | null;
  voteCount: number | null;
  /** TMDB's "standard" / "mid_season" / "finale"; null elsewhere. */
  episodeType: string | null;
}

export interface ProviderSeason {
  number: number;
  title: string | null;
  overview: string | null;
  coverUrl: string | null;
  /** First broadcast of the season ("2024-03-08"). */
  airDate: string | null;
  /** The source's own average score (TMDB, /10). */
  voteAverage: number | null;
  episodes: ProviderEpisode[];
}

/** Everything a provider knows about one media, in canonical form. */
export interface ProviderMediaDetails {
  summary: MediaSummaryResponseDto;
  overview: string | null;
  backdropUrl: string | null;
  genres: string[];
  status: string | null;
  releaseDate: string | null;
  movieReleaseDates?: import("@loomkeep/shared/rules").MovieReleaseDate[];
  /** Average minutes per episode (series/anime) or the film's runtime; null if unknown. */
  runtimeMin: number | null;
  /** ISO 3166-1 alpha-2 countries of origin; empty when the source names none. */
  originCountries: string[];
  externalIds: ProviderExternalId[];
  seasons: ProviderSeason[];
  /**
   * Every season the source lists is in `seasons`. Only then may a refresh
   * drop a stored season missing from it: one left out because it couldn't
   * be read isn't one the source withdrew.
   */
  allSeasonsRead?: boolean;
  /**
   * Where the title is included in a subscription, free or with ads, in
   * every country the source covers. Undefined when the source doesn't say,
   * which leaves the stored offers as they are.
   */
  streamingOffers?: ProviderStreamingOffer[];
}

export interface ProviderStreamingOffer {
  /** ISO 3166-1 alpha-2. */
  region: string;
  /** TMDB watch provider id. */
  providerId: number;
}

export interface CatalogProvider {
  readonly source: CatalogSource;
  /** `lang` (ISO 639-1, e.g. "fr"): the signed-in user's locale, when known. */
  search(
    query: string,
    type?: MediaType,
    page?: number,
    lang?: string,
  ): Promise<MediaSummaryResponseDto[]>;
  /** `lang` (ISO 639-1, e.g. "fr"): the signed-in user's locale, when known. */
  getDetails(
    sourceId: string,
    type: MediaType,
    lang?: string,
  ): Promise<ProviderMediaDetails>;
  /**
   * Live, non-persisted extras: where to watch, cast, similar titles.
   * `lang` (ISO 639-1, e.g. "fr"): the signed-in user's locale, when known.
   * `watchRegion` (ISO 3166-1, e.g. "FR"): the country of the offers.
   */
  getExtras(
    sourceId: string,
    type: MediaType,
    lang: string | undefined,
    watchRegion: string,
  ): Promise<MediaExtrasResponseDto>;
  /** Live detail of a cast entity (a TMDB person). */
  getPerson?(id: string): Promise<CastDetailResponseDto>;
}
