import type { BookSource } from "@loomkeep/shared/enums";
import type { ProviderExternalId } from "../../common/provider-external-id";
import type { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import type { RatingResponseDto } from "../../media/dto/rating-response.dto";
import type { BookSummaryResponseDto } from "../dto/book-summary-response.dto";

/** Everything a provider knows about one book, in canonical form. */
export interface ProviderBookDetails {
  summary: BookSummaryResponseDto;
  /** The same people as `summary.authors`, linkable to their page. */
  authorRefs: CreatorRefResponseDto[];
  overview: string | null;
  subtitle: string | null;
  publisher: string | null;
  genres: string[];
  pageCount: number | null;
  editionKey: string | null;
  releaseDate: string | null;
  /** Permalink to the picked edition's page on the source, when known. */
  website: string | null;
  /** Other books by the primary author, standing in for "similar titles". */
  sameAuthorBooks: BookSummaryResponseDto[];
  /** The source's own average rating, when known. */
  ratings: RatingResponseDto[];
  externalIds: ProviderExternalId<BookSource>[];
  /** Number of editions Open Library has catalogued for the work. */
  editionCount: number | null;
  /** ISBN of the picked edition, when known. */
  isbn: string | null;
  series: string | null;
  /** The source's series the work is a numbered volume of, when any. */
  seriesKey: string | null;
  /** Human-readable language of the picked edition, when known. */
  language: string | null;
  firstSentence: string | null;
  /** Free full-text scan on the Internet Archive, when Open Library links one. */
  readOnlineUrl: string | null;
  /** Cross-reference links (Goodreads, LibraryThing, Amazon…), when known. */
  externalLinks: { label: string; url: string }[];
}

/** A series kept to its whole-numbered volumes, in order. */
export interface ProviderBookSeries {
  key: string;
  title: string;
  members: (BookSummaryResponseDto & { position: number })[];
}
