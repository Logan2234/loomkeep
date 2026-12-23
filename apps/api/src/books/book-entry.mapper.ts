import {
  type BookOwnershipStatus,
  type BookSource,
} from "@loomkeep/shared/enums";
import type { BookExternalId, BookItem, Prisma } from "@prisma/client";
import { yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import {
  isLoanActive,
  LOAN_INCLUDE,
  loanFields,
} from "../work/entry-loan.util";
import { toReadingDto } from "./book-reading.mapper";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";
import type { BookItemResponseDto } from "./dto/book-item-response.dto";

export const ENTRY_INCLUDE = {
  bookItem: { include: { externalIds: true } },
  ...LOAN_INCLUDE,
  readings: {
    orderBy: { number: "desc" },
    include: { _count: { select: { sessions: true } } },
  },
  sessions: {
    orderBy: { occurredAt: "desc" },
    take: 1,
    select: { occurredAt: true },
  },
} satisfies Prisma.BookEntryInclude;

export type EntryWithBook = Prisma.BookEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

function toBookItemDto(
  book: BookItem & { externalIds: BookExternalId[] },
): BookItemResponseDto {
  return {
    id: book.id,
    title: book.title,
    authors: book.authors,
    coverUrl: book.coverUrl,
    pageCount: book.pageCount,
    canonicalSource: book.canonicalSource as BookSource,
    sourceId: canonicalExternalId(book, book.externalIds),
    releaseYear: yearOf(book.releaseDate),
  };
}

export function toEntryDto(
  entry: EntryWithBook,
  rating: number | null,
): BookEntryResponseDto {
  return {
    id: entry.id,
    book: toBookItemDto(entry.bookItem),
    status: entry.status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    currentPage: entry.currentPage,
    editionKey: entry.editionKey,
    referencePageCount: entry.referencePageCount,
    trackedReadingMinutes: entry.trackedReadingMinutes,
    lastSessionAt: entry.sessions[0]?.occurredAt.toISOString() ?? null,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    readings: entry.readings.map(toReadingDto),
    ownershipStatus: entry.ownershipStatus as BookOwnershipStatus,
    ownershipSource: entry.ownershipSource,
    ...loanFields(entry),
    loanActive: isLoanActive(entry),
  };
}
