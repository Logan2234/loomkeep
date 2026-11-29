import { MediaSummaryResponseDto } from "./media-summary-response.dto";

/**
 * Detail of a cast entity (a TMDB person today), fetched live for the cast
 * modal on the media page. Kept generic so other sources could fill it later.
 */
export class CastDetailResponseDto {
  name!: string;
  photoUrl!: string | null;

  /** One-line context, e.g. "1985 – Tokyo, Japan" for a person. */
  subtitle!: string | null;

  /** Biography; may be long or empty. */
  description!: string | null;

  /** Notable works, linkable to their own media page. */
  knownFor!: MediaSummaryResponseDto[];

  /** IMDb person id (`nm…`), for an external link; null when unknown. */
  imdbId!: string | null;

  /** Wikidata entity id (`Q…`), for an external link; null when unknown. */
  wikidataId!: string | null;

  /** Personal/official homepage, when the source exposes one. */
  homepage!: string | null;
}
