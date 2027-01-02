import { EntryStatus } from "../enums";

export const ENTRY_NOTES_MAX_LENGTH = 5000;
export const OWNERSHIP_SOURCE_MAX_LENGTH = 100;

/**
 * A WATCHING series/anime is "dormant" once nothing has been watched for this
 * many days — a derived signal, orthogonal to the status (there is no PAUSED
 * status: a paused show is just a WATCHING one left alone).
 */
export const DORMANT_AFTER_DAYS = 30;

/**
 * A work left alone this many days is no longer brought up again, by the home
 * page nor the monthly reminder; the statistics count it apart.
 */
export const FORGOTTEN_AFTER_DAYS = 180;

export type EpisodeWatchBatchAction = "watch" | "rewatch" | "unwatch";

export const MEDIA_SORT_KEYS = [
  "recent",
  "added",
  "title",
  "rating",
  "progress",
  "finished",
  "started",
  "released",
  "status",
] as const;
export type MediaSortKey = (typeof MEDIA_SORT_KEYS)[number];

export const MEDIA_SYNTHETIC_STATUS = {
  DORMANT: "DORMANT",
} as const;
export const MEDIA_FILTER_STATUSES = [
  ...Object.values(EntryStatus),
  ...Object.values(MEDIA_SYNTHETIC_STATUS),
] as const;
export type MediaFilterStatus = (typeof MEDIA_FILTER_STATUSES)[number];

/** Longest name kept for who an entry was borrowed from or lent to. */
export const LOAN_PERSON_MAX_LENGTH = 80;

/** Library list filter on loans: lent out, or borrowed and to give back. */
export const LOAN_FILTERS = ["LENT", "BORROWED"] as const;
export type LoanFilter = (typeof LOAN_FILTERS)[number];
