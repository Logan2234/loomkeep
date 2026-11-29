import { BookSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import { RatingResponseDto } from "../../media/dto/rating-response.dto";
import { BookEntryResponseDto } from "./book-entry-response.dto";
import { BookSummaryResponseDto } from "./book-summary-response.dto";

/**
 * Everything the book detail page needs in one call: catalogue metadata
 * (cached if persisted, else fetched live) + the current user's library state.
 * `entry` is null when the book is not in the library.
 */
export class BookDetailResponseDto {
  // See book-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: BookSource })
  source!: BookSource;

  sourceId!: string;
  title!: string;
  authors!: string[];

  /** The same people as `authors`, linkable to their page. */
  authorRefs!: CreatorRefResponseDto[];
  year!: number | null;
  coverUrl!: string | null;
  isAdult!: boolean;
  overview!: string | null;
  subtitle!: string | null;
  publisher!: string | null;

  /** Subjects/genres the source tags the book with. */
  genres!: string[];

  /** Number of pages, when known. */
  pageCount!: number | null;

  /** Source edition used for edition-specific pagination and cover data. */
  editionKey!: string | null;

  /** ISO first-publication date; null when the source has none. */
  releaseDate!: string | null;

  /** Permalink to the work's Open Library page, when known. */
  website!: string | null;

  /** Other books by the primary author — stands in for "similar titles". */
  sameAuthorBooks!: BookSummaryResponseDto[];

  /** Open Library's own average rating, when known. */
  ratings!: RatingResponseDto[];

  /** Number of editions Open Library has catalogued for the work. */
  editionCount!: number | null;

  /** ISBN of the picked edition (English when available), when known. */
  isbn!: string | null;
  series!: string | null;

  /** The Open Library series it's a numbered volume of, for its saga. */
  seriesKey!: string | null;

  /** Human-readable language of the picked edition, when known. */
  language!: string | null;
  firstSentence!: string | null;

  /** Free full-text scan on the Internet Archive, when Open Library links one. */
  readOnlineUrl!: string | null;

  /** Cross-reference links (Goodreads, LibraryThing, Amazon…), when known. */
  externalLinks!: { label: string; url: string }[];

  /** Cached work id when a public discussion can exist; null for a live-only item. */
  commentTargetId!: string | null;
  entry!: BookEntryResponseDto | null;
}

/**
 * A book page's first paint, from the row the instance already stores: no
 * catalogue call, so the fields only the catalogue gives stay empty until
 * the full detail answers. Null when nobody tracks the book yet.
 */
export class StoredBookDetailResponseDto {
  detail!: BookDetailResponseDto | null;
}

/** A book's catalogue details, before the reader's library state is added. */
export type BookDetails = Omit<
  BookDetailResponseDto,
  "commentTargetId" | "entry"
>;
