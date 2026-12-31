import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";

/**
 * The episode to watch next while rewatching a show: the one right after the
 * last episode seen again, so a skipped episode doesn't pull the viewer back.
 * Skipped ones come back once the end of the run is reached, since a rewatch
 * only ends by itself when every episode has been seen again. `run` is what the
 * rewatch covers, in airing order.
 */
export function nextInRewatch<T>(
  run: readonly T[],
  rewatched: (episode: T) => boolean,
): T | null {
  const last = run.findLastIndex(rewatched);
  return run[last + 1] ?? run.find((episode) => !rewatched(episode)) ?? null;
}

/**
 * The rewatches a series' viewings add up to, oldest first, by the date each
 * ended (null when undated): one per time every episode was seen beyond the
 * first. `viewings` holds each aired regular episode's dates. The migration
 * that created SeriesRewatch reads the history by the same rule.
 */
export function finishedRewatches(
  viewings: readonly (readonly (Date | null)[])[],
): (Date | null)[] {
  if (viewings.length === 0) return [];

  const byEpisode = viewings.map((dates) =>
    dates.toSorted((a, b) => (a?.getTime() ?? 0) - (b?.getTime() ?? 0)),
  );
  const times = Math.min(...byEpisode.map((dates) => dates.length));

  return Array.from({ length: Math.max(0, times - 1) }, (_, i) => {
    const dated = byEpisode.flatMap((dates) => dates[i + 1]?.getTime() ?? []);
    return dated.length > 0 ? new Date(Math.max(...dated)) : null;
  });
}

/**
 * How many times a work was seen to the end. A series keeps its count while a
 * new season is under way, and has none before its first end: catching up with
 * one still airing isn't seeing it through.
 */
export function timesSeen(entry: {
  type: MediaType;
  status: EntryStatus;
  rewatching: boolean;
  /** A series seen to the end before, whatever came out since. */
  finishedOnce: boolean;
  /** Beyond the first time. */
  rewatches: number;
}): number {
  const seenThrough =
    entry.rewatching || entry.status === "COMPLETED" || entry.finishedOnce;

  if (seenThrough) return 1 + entry.rewatches;
  return entry.type === "MOVIE" ? entry.rewatches : 0;
}
