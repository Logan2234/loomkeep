import type { LibrarySagaSort, SortOrder } from "@loomkeep/shared/contracts";
import {
  sagaComparator,
  sagaProgress,
  type SagaStatusReader,
} from "./saga-progress.util";

export interface SagaListFilters {
  q?: string;
  sort?: LibrarySagaSort;
  order?: SortOrder;
}

interface SagaDates {
  lastActivity: Date;
  lastFinished: Date | null;
}

interface ListedSaga<M> {
  key: string;
  title: string;
  members: M[];
  next: M | null;
  seen: number;
  released: number;
  lastActivityAt: string;
  finishedAt: string | null;
}

/** When the user last touched, and last finished, a work of each saga. */
export function sagaDates(
  entries: { key: string; updatedAt: Date; finishedAt: Date | null }[],
): Map<string, SagaDates> {
  const dates = new Map<string, SagaDates>();

  for (const { key, updatedAt, finishedAt } of entries) {
    const saga = dates.get(key);

    if (!saga) {
      dates.set(key, { lastActivity: updatedAt, lastFinished: finishedAt });
      continue;
    }

    if (updatedAt > saga.lastActivity) saga.lastActivity = updatedAt;

    if (finishedAt && (!saga.lastFinished || finishedAt > saga.lastFinished)) {
      saga.lastFinished = finishedAt;
    }
  }

  return dates;
}

/**
 * The sagas matching the search, split by where the user stands in each and
 * sorted. One never started stays out (see `sagaProgress`).
 */
export function listSagasByProgress<M extends { title: string }>(
  sagas: { key: string; title: string; members: M[] }[],
  dates: Map<string, SagaDates>,
  reader: SagaStatusReader<M>,
  filters: SagaListFilters,
): Record<"inProgress" | "waiting" | "finished", ListedSaga<M>[]> {
  const q = filters.q?.trim().toLowerCase();
  const result = {
    inProgress: [] as ListedSaga<M>[],
    waiting: [] as ListedSaga<M>[],
    finished: [] as ListedSaga<M>[],
  };

  for (const { key, title, members } of sagas) {
    if (
      q &&
      ![title, ...members.map((m) => m.title)].some((t) =>
        t.toLowerCase().includes(q),
      )
    ) {
      continue;
    }

    const progress = sagaProgress(members, reader);
    if (progress.state === "none") continue;
    const { lastActivity, lastFinished } = dates.get(key)!;
    result[progress.state].push({
      key,
      title,
      members,
      next: progress.next,
      seen: progress.seen,
      released: progress.released,
      lastActivityAt: lastActivity.toISOString(),
      finishedAt: lastFinished?.toISOString() ?? null,
    });
  }

  const compare = sagaComparator(filters.sort ?? "recent");
  const direction = filters.order === "asc" ? -1 : 1;

  for (const list of Object.values(result)) {
    list.sort((a, b) => compare(a, b) * direction);
  }

  return result;
}
