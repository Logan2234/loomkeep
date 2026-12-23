import type { BookStatus } from "../enums";
import type { SESSION_FILTER_PAUSED } from "./session";

export const READING_GOAL_LIMITS = { min: 1, max: 1000 } as const;
export const MAX_PAGE_NUMBER = 100000;
/** Above any printed edition: the bound on the page count a reader declares. */
export const MAX_REFERENCE_PAGE_COUNT = 5000;

export const BOOK_SORT_KEYS = [
  "added",
  "title",
  "author",
  "rating",
  "pages",
  "progress",
  "finished",
  "started",
  "released",
  "status",
] as const;
export type BookSortKey = (typeof BOOK_SORT_KEYS)[number];

export type BookFilterStatus = BookStatus | typeof SESSION_FILTER_PAUSED;
