import { DORMANT_AFTER_DAYS, FORGOTTEN_AFTER_DAYS } from "../contracts/library";
import type { BookStatus, EntryStatus, GameStatus } from "../enums";

/** Whether an entry is a WATCHING series/anime with no recent viewing. */
export function isDormant(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs > DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** Whether a dormant entry has gone untouched too long to be suggested again. */
export function isForgotten(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs >= FORGOTTEN_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * A work in progress whose latest session is over 30 days old: nothing was
 * decided about it, so its status stays; it is only worth pausing.
 */
export function isSetAside(
  entry: { status: string; lastSessionAt: string | Date | null },
  activeStatus: string,
  now: Date = new Date(),
): boolean {
  if (entry.status !== activeStatus || !entry.lastSessionAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastSessionAt).getTime();
  return elapsedMs > DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Whether a work can be paused: not one that is finished, nor a game without an
 * end, which there is nothing to put on hold of.
 */
export const canPause = (status: GameStatus | BookStatus): boolean =>
  status !== "ONGOING" && status !== "COMPLETED" && status !== "READ";

/**
 * Whether a session takes a paused work up again: newer than all the others,
 * and recent. One logged long after the fact only completes the history.
 */
export function resumesPaused(
  occurredAt: Date,
  lastSessionAt: Date | null,
  now: Date = new Date(),
): boolean {
  const elapsedMs = now.getTime() - occurredAt.getTime();
  return (
    (!lastSessionAt || occurredAt > lastSessionAt) &&
    elapsedMs <= DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000
  );
}
