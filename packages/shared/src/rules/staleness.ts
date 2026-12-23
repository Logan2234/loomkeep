import { DORMANT_AFTER_DAYS, GHOST_AFTER_DAYS } from "../contracts/library";
import type { EntryStatus } from "../enums";

/** Whether an entry is a WATCHING series/anime with no recent viewing. */
export function isDormant(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs > DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** Whether a dormant entry has gone untouched long enough to be a ghost. */
export function isGhost(
  entry: { status: EntryStatus; lastWatchedAt: string | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== "WATCHING" || !entry.lastWatchedAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastWatchedAt).getTime();
  return elapsedMs >= GHOST_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** A currently active work whose latest dated session is older than 30 days. */
export function isSessionPaused(
  entry: { status: string; lastSessionAt: string | Date | null },
  activeStatus: string,
  now: Date = new Date(),
): boolean {
  if (entry.status !== activeStatus || !entry.lastSessionAt) return false;
  const elapsedMs = now.getTime() - new Date(entry.lastSessionAt).getTime();
  return elapsedMs > DORMANT_AFTER_DAYS * 24 * 60 * 60 * 1000;
}
