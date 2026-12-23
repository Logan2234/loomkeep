import { EntryStatus } from "../enums";

export const ENTRY_NOTES_MAX_LENGTH = 5000;
export const OWNERSHIP_SOURCE_MAX_LENGTH = 100;

/**
 * A WATCHING series/anime is "dormant" once nothing has been watched for this
 * many days — a derived signal, orthogonal to the status (there is no PAUSED
 * status: a paused show is just a WATCHING one left alone).
 */
export const DORMANT_AFTER_DAYS = 30;

/** Whether an entry is a WATCHING series/anime with no recent viewing. */
export function isDormant(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs > DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** A dormant series/anime left alone this many days is a "ghost". */
export const GHOST_AFTER_DAYS = 180;

/** Whether a dormant entry has gone untouched long enough to be a ghost. */
export function isGhost(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs >= GHOST_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** Most episodes one bulk watch action can touch. */
export const EPISODE_WATCH_BATCH_MAX = 500;
/** Most watches one undo can touch: a bulk unmark takes every rewatch along. */
export const EPISODE_WATCH_UNDO_MAX = 5000;

export type EpisodeWatchBatchAction = "watch" | "rewatch" | "unwatch";

export function episodeCode(
  season: number | null,
  episode: number | null,
): string {
  return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
}

export function progressPercent(
  progress:
    { watchedEpisodes: number; totalEpisodes: number } | null | undefined,
): number {
  if (!progress || progress.totalEpisodes === 0) return 0;
  const { watchedEpisodes, totalEpisodes } = progress;
  const percent = Math.round((watchedEpisodes / totalEpisodes) * 100);
  // 466 of 467 isn't finished, nor 1 of 467 unstarted.
  if (watchedEpisodes > 0 && watchedEpisodes < totalEpisodes)
    return Math.min(99, Math.max(1, percent));
  return percent;
}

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
  GHOST: "GHOST",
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
