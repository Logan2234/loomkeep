import {
  type BookSortKey,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import { BookStatus } from "@loomkeep/shared/enums";
import type { BookStatus as DbBookStatus, Prisma } from "@prisma/client";
import { parseEnumList } from "../common/parse-enum-param.util";
import { compareTitles } from "../common/sort.util";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  nullableDateSort,
  pausedStatusClause,
  searchTerm,
  titleContains,
} from "../work/entry-lifecycle.util";
import { possessionWhere } from "../work/entry-loan.util";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";
import type { BookItemResponseDto } from "./dto/book-item-response.dto";

/** The shared list filters, plus books anyone can read online for free. */
export interface BookListFilters extends ListEntriesFilters {
  freeToRead?: boolean;
}

const BOOK_STATUS_SORT_ORDER = [
  "TO_READ",
  "READING",
  "READ",
  "DROPPED",
] as const;

/** What ranking a book entry reads — a light slice of its DTO. */
type BookRow = Pick<
  BookEntryResponseDto,
  "id" | "status" | "rating" | "currentPage"
> & {
  book: Pick<BookItemResponseDto, "title" | "authors" | "pageCount">;
};

export const BOOK_ROW_SELECT = {
  id: true,
  bookItemId: true,
  status: true,
  currentPage: true,
  bookItem: {
    select: { title: true, authors: true, pageCount: true },
  },
} satisfies Prisma.BookEntrySelect;

/** The sorts on a stored column, which Postgres pages itself. */
type BookSqlSort = "added" | "finished" | "started" | "released";

// Unset dates go last in the natural (newest first) order. Not "pages": an
// unknown page count ranks as 0, level with a real 0, which NULLS LAST would
// split.
export const BOOK_SQL_SORTS: Record<
  BookSqlSort,
  (asc: boolean) => Prisma.BookEntryOrderByWithRelationInput[]
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  finished: (asc) => [
    {
      finishedAt: nullableDateSort(asc),
    },
  ],
  started: (asc) => [
    {
      startedAt: nullableDateSort(asc),
    },
  ],
  released: (asc) => [
    {
      bookItem: {
        releaseDate: nullableDateSort(asc),
      },
    },
  ],
};

function readPct(e: BookRow): number {
  return e.book.pageCount ? e.currentPage / e.book.pageCount : 0;
}

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
export function compareBookEntries(
  sort: Exclude<BookSortKey, BookSqlSort>,
  a: BookRow,
  b: BookRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.book.title, b.book.title, locale);
    case "author":
      return compareTitles(
        a.book.authors[0] ?? "",
        b.book.authors[0] ?? "",
        locale,
      );
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "pages":
      return (b.book.pageCount ?? 0) - (a.book.pageCount ?? 0);
    case "progress":
      return readPct(b) - readPct(a);
    case "status":
      return (
        BOOK_STATUS_SORT_ORDER.indexOf(a.status) -
        BOOK_STATUS_SORT_ORDER.indexOf(b.status)
      );
  }
}

/** The entries the list shows under the filters: its page, its counts, its bulk actions. */
export function bookEntryWhere(
  userId: string,
  filters: BookListFilters,
): Prisma.BookEntryWhereInput {
  const q = searchTerm(filters);
  const statuses = parseEnumList(
    filters.statuses ?? [],
    [...Object.values(BookStatus), SESSION_FILTER_PAUSED],
    "status",
  );
  const persistedStatuses = statuses.filter(
    (status) => status !== SESSION_FILTER_PAUSED,
  ) as DbBookStatus[];
  const statusFilters: Prisma.BookEntryWhereInput[] = [];

  if (persistedStatuses.length > 0) {
    statusFilters.push({ status: { in: persistedStatuses } });
  }

  if (statuses.includes(SESSION_FILTER_PAUSED)) {
    statusFilters.push(pausedStatusClause(BookStatus.READING, new Date()));
  }

  return {
    userId,
    AND: statusFilters.length > 0 ? [{ OR: statusFilters }] : undefined,
    favorite: filters.favorite ? true : undefined,
    ...possessionWhere(filters),
    bookItem:
      q || filters.freeToRead
        ? {
            title: q ? titleContains(q) : undefined,
            readOnlineUrl: filters.freeToRead ? { not: null } : undefined,
          }
        : undefined,
  };
}
