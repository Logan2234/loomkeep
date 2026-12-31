import { finishedRewatches } from "./rewatch.util";

/**
 * Where a series or anime stands with a viewer, beyond its episodes' own
 * viewings: whether it was seen to the end before, the rewatch under way and
 * those that ended. Every change goes through these functions, so that the
 * status, the ticks and the count can't disagree:
 *
 * - `startRewatch`, from a series caught up with;
 * - `stopRewatch`, which counts nothing, and `finishRewatch`, which counts it
 *   with whatever was skipped;
 * - `settle`, after any change to the viewings, and `readHistory` after an
 *   import.
 *
 * A rewatch covers what had been seen when it began (`rewatchScope`): a season
 * that comes out meanwhile isn't part of it.
 */

/** A regular episode (season > 0), specials being left out of all of this. */
export interface StateEpisode {
  id: string;
  /** Out by now; an undated one counts as out. */
  aired: boolean;
  /** When it was seen, null for a viewing nothing dates. */
  viewings: readonly (Date | null)[];
}

export interface StateRewatch {
  /** Null until it is saved. */
  id: string | null;
  /**
   * Null when the viewer declared it (added by hand, finished with episodes
   * skipped) or an import brought it: it stands whatever happens to the
   * viewings. Otherwise it only counts as long as they back it.
   */
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface SeriesState {
  finishedOnce: boolean;
  firstFinishedAt: Date | null;
  rewatchStartedAt: Date | null;
  rewatches: readonly StateRewatch[];
}

/** A viewing just taken away. */
export interface RemovedViewing {
  episodeId: string;
  watchedAt: Date | null;
}

const wasSeen = (episode: StateEpisode) => episode.viewings.length > 0;

/** An undated viewing always predates the dated ones. */
const seenBefore = (episode: StateEpisode, date: Date) =>
  episode.viewings.some((at) => at === null || at < date);

const seenBetween = (episode: StateEpisode, from: Date, to: Date | null) =>
  episode.viewings.some((at) => at !== null && at >= from && (!to || at < to));

/** What a rewatch begun then is made of: the episodes already seen by then. */
export const rewatchScope = <E extends StateEpisode>(
  episodes: readonly E[],
  startedAt: Date,
): E[] => episodes.filter((episode) => seenBefore(episode, startedAt));

/** Everything out was seen: the only place a rewatch starts from. */
export const isCaughtUp = (episodes: readonly StateEpisode[]): boolean =>
  episodes.some(wasSeen) &&
  episodes.every((episode) => !episode.aired || wasSeen(episode));

/**
 * When a series was first seen to the end: the latest of its episodes' first
 * viewings. Null when one is unseen or undated, or when a rewatch ended no
 * later: an import dates every viewing of an episode by the last one.
 */
export function firstFinish(
  viewings: readonly (readonly (Date | null)[])[],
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

const rememberFirstFinish = (
  state: SeriesState,
  episodes: readonly StateEpisode[],
): SeriesState =>
  state.finishedOnce
    ? state
    : {
        ...state,
        finishedOnce: true,
        firstFinishedAt: firstFinish(
          episodes.filter(wasSeen).map((episode) => episode.viewings),
          state.rewatches.map((rewatch) => rewatch.finishedAt),
        ),
      };

/**
 * Whether taking these viewings away leaves an episode of the first time round
 * without any: the series is no longer one seen to the end. An episode first
 * seen since then (a later season) says nothing of it.
 */
function undoesFirstFinish(
  state: SeriesState,
  episodes: readonly StateEpisode[],
  removed: readonly RemovedViewing[],
): boolean {
  const unseen = new Set(
    episodes.filter((episode) => !wasSeen(episode)).map(({ id }) => id),
  );
  const starts = [
    state.rewatchStartedAt,
    ...state.rewatches.map((rewatch) => rewatch.startedAt),
  ].flatMap((date) => date?.getTime() ?? []);
  const firstEnd =
    state.firstFinishedAt ??
    (starts.length > 0 ? new Date(Math.min(...starts)) : null);

  return removed.some(
    ({ episodeId, watchedAt }) =>
      unseen.has(episodeId) &&
      (!firstEnd || !watchedAt || watchedAt <= firstEnd),
  );
}

/**
 * Drops the ended rewatches their viewings no longer back. The latest one goes
 * on from where it stood instead, unless another is under way.
 */
function checkRewatches(
  state: SeriesState,
  episodes: readonly StateEpisode[],
): SeriesState {
  const kept = new Set<StateRewatch>(state.rewatches);
  let { rewatchStartedAt } = state;
  let nextStart = rewatchStartedAt;

  const own = state.rewatches
    .filter((rewatch) => rewatch.startedAt !== null)
    .toSorted((a, b) => b.startedAt!.getTime() - a.startedAt!.getTime());

  for (const rewatch of own) {
    const startedAt = rewatch.startedAt!;
    const scope = rewatchScope(episodes, startedAt);
    const backed =
      scope.length > 0 &&
      scope.every((episode) => seenBetween(episode, startedAt, nextStart));

    if (!backed) {
      kept.delete(rewatch);
      if (nextStart || scope.length === 0) continue;
      rewatchStartedAt = startedAt;
    }

    nextStart = startedAt;
  }

  return {
    ...state,
    rewatchStartedAt,
    rewatches: state.rewatches.filter((rewatch) => kept.has(rewatch)),
  };
}

/** Ends the rewatch under way once all of it was seen again, counting it. */
function closeRewatch(
  state: SeriesState,
  episodes: readonly StateEpisode[],
): SeriesState {
  const startedAt = state.rewatchStartedAt;
  if (!startedAt) return state;

  const scope = rewatchScope(episodes, startedAt);
  if (scope.length === 0) return { ...state, rewatchStartedAt: null };
  if (!scope.every((episode) => seenBetween(episode, startedAt, null)))
    return state;

  return {
    ...state,
    rewatchStartedAt: null,
    rewatches: [
      ...state.rewatches,
      { id: null, startedAt, finishedAt: lastSeen(scope, startedAt) },
    ],
  };
}

function lastSeen(episodes: readonly StateEpisode[], since: Date): Date | null {
  const times = episodes
    .flatMap((episode) => episode.viewings)
    .flatMap((at) => (at && at >= since ? [at.getTime()] : []));
  return times.length > 0 ? new Date(Math.max(...times)) : null;
}

/**
 * The state after viewings were added or taken away. While the series isn't
 * one seen to the end, its past rewatches are kept aside, uncounted: undoing
 * an untick brings them back, seeing it all afresh drops them.
 */
export function settle(
  state: SeriesState,
  episodes: readonly StateEpisode[],
  removed: readonly RemovedViewing[] = [],
): SeriesState {
  let next = state;

  if (next.finishedOnce && undoesFirstFinish(next, episodes, removed)) {
    next = {
      ...next,
      finishedOnce: false,
      firstFinishedAt: null,
      rewatchStartedAt: null,
    };
  }

  if (!next.finishedOnce) {
    if (episodes.length === 0 || !episodes.every(wasSeen)) return next;
    next = rememberFirstFinish(checkRewatches(next, episodes), episodes);
  }

  return closeRewatch(checkRewatches(next, episodes), episodes);
}

/**
 * What an import's viewings tell of the times the series was seen, unless some
 * are known already: a re-run of the same import adds none.
 */
export function readHistory(
  state: SeriesState,
  episodes: readonly StateEpisode[],
): SeriesState {
  const past =
    state.rewatchStartedAt || state.rewatches.length > 0
      ? []
      : finishedRewatches(
          episodes
            .filter((episode) => episode.aired)
            .map((episode) => episode.viewings),
        );
  if (past.length === 0) return settle(state, episodes);

  return settle(
    rememberFirstFinish(
      {
        ...state,
        rewatches: past.map((finishedAt) => ({
          id: null,
          startedAt: null,
          finishedAt,
        })),
      },
      episodes,
    ),
    episodes,
  );
}

/**
 * Begins a rewatch, null when the series isn't caught up with. `from` is the
 * viewing that prompted it, its first one; without it, nothing is seen again
 * yet. Never guessed: the latest viewing may be the end of the last rewatch.
 */
export function startRewatch(
  state: SeriesState,
  episodes: readonly StateEpisode[],
  now: Date,
  from: Date | null = null,
): SeriesState | null {
  if (state.rewatchStartedAt) return state;
  if (!isCaughtUp(episodes)) return null;

  // Part of a rewatch that ended already: confirming it twice starts nothing.
  const counted =
    from !== null &&
    state.rewatches.some(
      ({ startedAt, finishedAt }) =>
        startedAt && finishedAt && startedAt <= from && from <= finishedAt,
    );
  if (counted) return state;

  // From a viewing of the first time round, first viewings would count as
  // seen again.
  const isSecondTime =
    from !== null &&
    episodes.every((episode) => !wasSeen(episode) || seenBefore(episode, from));

  return settle(
    {
      ...rememberFirstFinish(state, episodes),
      rewatchStartedAt: isSecondTime ? from : afterViewings(now, episodes),
    },
    episodes,
  );
}

/** `now`, or just after a viewing of that very millisecond. */
const afterViewings = (now: Date, episodes: readonly StateEpisode[]): Date =>
  episodes.some((episode) =>
    episode.viewings.some((at) => at?.getTime() === now.getTime()),
  )
    ? new Date(now.getTime() + 1)
    : now;

/** Back to where the series stood, nothing counted. */
export const stopRewatch = (state: SeriesState): SeriesState =>
  state.rewatchStartedAt ? { ...state, rewatchStartedAt: null } : state;

/** The viewer says it is done, episodes skipped or not: it counts. */
export function finishRewatch(
  state: SeriesState,
  episodes: readonly StateEpisode[],
  now: Date,
): SeriesState {
  const startedAt = state.rewatchStartedAt;
  if (!startedAt) return state;

  return {
    ...state,
    rewatchStartedAt: null,
    rewatches: [
      ...state.rewatches,
      {
        id: null,
        startedAt: null,
        finishedAt: lastSeen(episodes, startedAt) ?? now,
      },
    ],
  };
}
