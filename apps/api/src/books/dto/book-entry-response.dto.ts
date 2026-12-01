import type {
  BookOwnershipStatus,
  BookStatus,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { BookItemResponseDto } from "./book-item-response.dto";

export class BookReadingResponseDto {
  id!: string;
  number!: number;
  status!: TrackingCycleStatus;
  editionKey!: string | null;
  referencePageCount!: number | null;
  currentPage!: number;
  startedAt!: string | null;
  finishedAt!: string | null;
  sessionCount!: number;
  trackedMinutes!: number;
  pagesRead!: number;

  /** True when migrated history only supplied a completion date. */
  legacyIncomplete!: boolean;
}

export class BookEntryResponseDto {
  id!: string;
  book!: BookItemResponseDto;
  status!: BookStatus;

  /** 0–10, half-points allowed. */
  rating!: number | null;
  notes!: string | null;
  favorite!: boolean;

  /** Current reading position, in pages (0 = not started). */
  currentPage!: number;

  /** Edition used as the reference for page progress. */
  editionKey!: string | null;
  referencePageCount!: number | null;

  /** Sum of dated reading sessions recorded in Loomkeep. */
  trackedReadingMinutes!: number;

  /** Latest dated reading session, used for the derived paused signal. */
  lastSessionAt!: string | null;
  startedAt!: string | null;
  finishedAt!: string | null;

  /** When the entry was added to the library (ISO). */
  createdAt!: string;

  /** Reading history, current one first. */
  readings!: BookReadingResponseDto[];

  /** How the user holds this book, if set (NONE = unset). */
  ownershipStatus!: BookOwnershipStatus;

  /** Free-form detail for DIGITAL/AUDIO (e.g. "Kindle"); null otherwise. */
  ownershipSource!: string | null;

  /** A PHYSICAL copy currently lent to someone. */
  lentOut!: boolean;

  /** A loan runs: a PHYSICAL copy lent out, or a BORROWED one given a person or a date. */
  loanActive!: boolean;

  /** Who it was borrowed from (BORROWED) or lent to (lentOut); a private note. */
  loanPerson!: string | null;

  /** Since when the loan runs (YYYY-MM-DD). */
  loanSince!: string | null;
}
