import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";

/**
 * The episode to watch next while rewatching a show: the one right after the
 * last episode seen again, so a skipped episode doesn't pull the viewer back.
 * Skipped ones come back once the end of the run is reached, since a rewatch
 * only ends when every episode has been seen again. `run` is the regular run
 * in airing order, aired episodes only.
 */
export function nextInRewatch<T>(
  run: readonly T[],
  rewatched: (episode: T) => boolean,
): T | null {
  const last = run.findLastIndex(rewatched);
  return run[last + 1] ?? run.find((episode) => !rewatched(episode)) ?? null;
}

/**
 * The rewatches a series' viewings add up to, oldest first, with the dates each
 * began and ended (null when undated): one per time every episode was seen beyond the
 * first. `viewings` holds each aired regular episode's dates. The migration
 * that created SeriesRewatch reads the history by the same rule.
 */
export function finishedRewatches(
  viewings: readonly (Date | null)[][],
): { startedAt: Date | null; finishedAt: Date | null }[] {
  if (viewings.length === 0) return [];

  const byEpisode = viewings.map((dates) =>
    [...dates].sort((a, b) => (a?.getTime() ?? 0) - (b?.getTime() ?? 0)),
  );
  const times = Math.min(...byEpisode.map((dates) => dates.length));

  return Array.from({ length: Math.max(0, times - 1) }, (_, i) => {
    const dated = byEpisode.flatMap((dates) => dates[i + 1]?.getTime() ?? []);
    return dated.length > 0
      ? {
          startedAt: new Date(Math.min(...dated)),
          finishedAt: new Date(Math.max(...dated)),
        }
      : { startedAt: null, finishedAt: null };
  });
}

/**
 * When a series was first seen to the end: the latest of its episodes' first
 * viewings. Null when one is unseen or undated, or when a rewatch ended no
 * later: an import dates every viewing of an episode by the last one.
 */
export function firstFinish(
  viewings: readonly (Date | null)[][],
  rewatches: readonly (Date | null)[],
): Date | null {
  const firsts = viewings.map((dates) =>
    dates.length === 0 || dates.includes(null)
      ? null
      : Math.min(...dates.map((date) => date!.getTime())),
  );
  if (firsts.length === 0 || firsts.includes(null)) return null;

  const finish = Math.max(...firsts.map((first) => first!));
  return rewatches.some((date) => date && date.getTime() <= finish)
    ? null
    : new Date(finish);
}

/**
 * How many times a work was seen to the end. A series keeps its count while a
 * new season is under way, and loses it once every episode is unticked.
 */
export function timesSeen(entry: {
  type: MediaType;
  status: EntryStatus;
  rewatching: boolean;
  /** A series seen to the end before, whatever came out since. */
  finishedOnce: boolean;
  /** Beyond the first time. */
  rewatches: number;
  watchedEpisodes: number;
}): number {
  const seenThrough =
    entry.rewatching ||
    entry.status === "COMPLETED" ||
    entry.status === "UP_TO_DATE";

  if (seenThrough) return 1 + entry.rewatches;
  if (entry.type === "MOVIE") return entry.rewatches;
  return entry.watchedEpisodes > 0 &&
    (entry.finishedOnce || entry.rewatches > 0)
    ? 1 + entry.rewatches
    : 0;
}
