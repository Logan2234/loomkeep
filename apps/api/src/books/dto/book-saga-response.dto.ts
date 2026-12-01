import type { LibrarySagaDto } from "@loomkeep/shared/contracts";
import type { BookStatus } from "@loomkeep/shared/enums";
import { BookSummaryResponseDto } from "./book-summary-response.dto";

/** One volume of a book series, in reading order. */
export class BookSagaMemberResponseDto extends BookSummaryResponseDto {
  /** Its number in the series: whole volumes only, no novella or omnibus. */
  position!: number;

  /** The reader's library status, null when not tracked. */
  status!: BookStatus | null;
}

/** An Open Library series, kept to its numbered volumes. */
export class BookSagaResponseDto {
  /** Open Library's series id, e.g. `OL326110L`. */
  key!: string;
  title!: string;
  members!: BookSagaMemberResponseDto[];
}

/** `GET /books/:source/:sourceId/saga`. */
export class BookSagaLookupResponseDto {
  /** Null when the series has fewer than two numbered volumes. */
  saga!: BookSagaResponseDto | null;
}

export class LibraryBookSagaResponseDto implements LibrarySagaDto<BookSagaMemberResponseDto> {
  key!: string;
  title!: string;
  members!: BookSagaMemberResponseDto[];
  next!: BookSagaMemberResponseDto | null;
  seen!: number;
  released!: number;
  lastActivityAt!: string;
  finishedAt!: string | null;
}

export class LibraryBookSagasResponseDto {
  inProgress!: LibraryBookSagaResponseDto[];
  waiting!: LibraryBookSagaResponseDto[];
  finished!: LibraryBookSagaResponseDto[];
}
