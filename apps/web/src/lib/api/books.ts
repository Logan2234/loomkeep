import type {
  BulkEntriesTargetBody,
  BulkUpdateBookEntriesBody,
  CreateBookSessionDto,
  UpdateBookEntryDto,
  UpdateBookSessionDto,
  UpsertBookEntryDto,
  UpsertReadingGoalDto,
} from "#lib/api/generated/contracts.js";
import {
  type BookFilterStatus,
  type BookSortKey,
  type LibrarySagaSort,
  type LoanFilter,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { pageParam } from "./query-params";

import { getLocale } from "../paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

export const searchBooks = (query: string) =>
  typedRequest("/books/search", { query: { q: query, lang: getLocale() } });

export interface ListBooksFilters {
  /** Only the entries lent out, or borrowed and to give back. */
  loan?: LoanFilter;
  query?: string;
  favorite?: boolean;
  /** Only books anyone can read online for free. */
  freeToRead?: boolean;
  statuses?: BookFilterStatus[];
  sort?: BookSortKey;
  order?: SortOrder;
  page?: number;
}

export function listBooks(filters: ListBooksFilters = {}) {
  return typedRequest("/books", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      free: filters.freeToRead ? "true" : undefined,
      status: filters.statuses,
      sort: filters.sort,
      order: filters.order,
      page: pageParam(filters.page),
    },
  });
}

/** What's left in the pile among the entries `listBooks` returns for the same filters. */
export function getBooksPile(filters: ListBooksFilters = {}) {
  return typedRequest("/books/pile", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      free: filters.freeToRead ? "true" : undefined,
      status: filters.statuses,
    },
  });
}

/** How many entries each status pill would show, for the same filters as `listBooks`. */
export function getBookStatusCounts(
  filters: Omit<ListBooksFilters, "statuses"> = {},
) {
  return typedRequest("/books/status-counts", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      free: filters.freeToRead ? "true" : undefined,
    },
  });
}

/**
 * What the instance already stores about a book, answered without calling
 * Open Library: the page shows it while getBookDetail completes it. Null when
 * nobody tracks the book yet.
 */
export const getStoredBookDetail = (source: string, sourceId: string) =>
  typedRequest("/books/{source}/{sourceId}/stored", {
    params: { source: source.toLowerCase(), sourceId },
  }).then((r) => r.detail);

export function getBookDetail(
  source: string,
  sourceId: string,
  edition?: string,
) {
  return typedRequest("/books/{source}/{sourceId}", {
    params: { source: source.toLowerCase(), sourceId },
    query: { lang: getLocale(), edition },
  });
}

export function getBookEditions(source: string, sourceId: string) {
  return typedRequest("/books/{source}/{sourceId}/editions", {
    params: { source: source.toLowerCase(), sourceId },
    query: { lang: getLocale() },
  });
}

export const upsertBookEntry = (body: UpsertBookEntryDto) =>
  typedRequest("/books", { method: "PUT", body });

export const updateBookEntry = (entryId: string, body: UpdateBookEntryDto) =>
  typedRequest("/books/entries/{id}", {
    method: "PATCH",
    params: { id: entryId },
    body,
  });

export const deleteBookEntry = (entryId: string): Promise<void> =>
  typedRequest("/books/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

export const getBookSessions = (entryId: string, page = 1) =>
  typedRequest("/books/entries/{id}/sessions", {
    params: { id: entryId },
    query: { page: String(page) },
  });

export const createBookSession = (
  entryId: string,
  body: CreateBookSessionDto,
) =>
  typedRequest("/books/entries/{id}/sessions", {
    method: "POST",
    params: { id: entryId },
    body,
  });

export const updateBookSession = (
  sessionId: string,
  body: UpdateBookSessionDto,
) =>
  typedRequest("/books/sessions/{id}", {
    method: "PATCH",
    params: { id: sessionId },
    body,
  });

export const deleteBookSession = (sessionId: string): Promise<void> =>
  typedRequest("/books/sessions/{id}", {
    method: "DELETE",
    params: { id: sessionId },
  });

export const getReadingGoal = (year: number) =>
  typedRequest("/books/reading-goal", { query: { year: String(year) } });

export const upsertReadingGoal = (body: UpsertReadingGoalDto) =>
  typedRequest("/books/reading-goal", { method: "PUT", body });

export const bulkUpdateBookEntries = (body: BulkUpdateBookEntriesBody) =>
  typedRequest("/books/entries/bulk", { method: "POST", body });

export const bulkDeleteBookEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/books/entries/bulk-delete", { method: "POST", body });

/** A series' numbered volumes, each with the reader's status. */
export const getBookSaga = (seriesKey: string) =>
  typedRequest("/books/series/{seriesKey}", {
    params: { seriesKey },
    query: { lang: getLocale() },
  });

export interface BookSagaFilters {
  query?: string;
  sort?: LibrarySagaSort;
  order?: SortOrder;
}

/** The reader's series: started, then finished. */
export const listBookSagas = (filters: BookSagaFilters = {}) =>
  typedRequest("/books/sagas", {
    query: {
      q: filters.query || undefined,
      sort: filters.sort,
      order: filters.order,
      lang: getLocale(),
    },
  });
