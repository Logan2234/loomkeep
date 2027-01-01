import type {
  BulkEntriesTargetBody,
  BulkUpdateEntriesBody,
  EpisodeWatchBatchDto,
  EpisodeWatchRestoreBodyDto,
  LibraryEntryDto,
  RemovedEpisodeWatchesDto,
  UpsertEntryDto,
} from "#lib/api/generated/contracts.js";
import {
  type EpisodeWatchBatchAction,
  type LibrarySagaSort,
  type MediaFilterStatus,
  type MediaSortKey,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { type MediaType } from "@loomkeep/shared/enums";
import {
  libraryFilterQuery,
  libraryPageQuery,
  type LibraryFilters,
} from "./query-params";

import { settleDeferred } from "#lib/ui/deferred-action.js";
import { getLocale } from "../paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

export interface ListLibraryFilters extends LibraryFilters<
  MediaFilterStatus,
  MediaSortKey
> {
  types?: MediaType[];
  /** Only the titles one of the user's streaming services includes. */
  onMyServices?: boolean;
}

const mediaFilterQuery = (filters: ListLibraryFilters) => ({
  ...libraryFilterQuery(filters),
  type: filters.types,
  services: filters.onMyServices ? "mine" : undefined,
});

export interface LibrarySagaFilters {
  query?: string;
  types?: MediaType[];
  sort?: LibrarySagaSort;
  order?: SortOrder;
}

/** The library's sagas in progress, and the ones waiting on a sequel. */
export const listLibrarySagas = (filters: LibrarySagaFilters = {}) =>
  typedRequest("/media/sagas", {
    query: {
      q: filters.query || undefined,
      type: filters.types,
      sort: filters.sort,
      order: filters.order,
      lang: getLocale(),
    },
  });

/** Tracked-item count per domain, the user's hidden domains included. */
export const getLibraryDomainCounts = () =>
  typedRequest("/library/domain-counts");

/** Every tracked work and its effective status, in one request (search's "already added" flags). */
export const listTrackedMedia = () => typedRequest("/media/tracked");

export const listLibrary = (filters: ListLibraryFilters = {}) =>
  typedRequest("/media", {
    query: { ...mediaFilterQuery(filters), ...libraryPageQuery(filters) },
  });

/** What's left to watch among the entries `listLibrary` returns for the same filters. */
export const getLibraryPile = (filters: ListLibraryFilters = {}) =>
  typedRequest("/media/pile", { query: mediaFilterQuery(filters) });

/** How many entries each status pill would show, for the same filters as `listLibrary`. */
export function getLibraryStatusCounts(
  filters: Omit<ListLibraryFilters, "statuses"> = {},
) {
  return typedRequest("/media/status-counts", {
    query: mediaFilterQuery(filters),
  });
}

export const upsertLibraryEntry = (body: UpsertEntryDto) =>
  settleDeferred("library").then(() =>
    typedRequest("/media", { method: "PUT", body }),
  );

export const updateLibraryEntry = (
  entryId: string,
  body: Partial<
    Pick<
      LibraryEntryDto,
      | "status"
      | "rating"
      | "notes"
      | "favorite"
      | "ownershipStatus"
      | "ownershipSource"
      | "lentOut"
      | "loanPerson"
      | "loanSince"
      | "episodeAlertsMuted"
      | "movieReleaseAlertsEnabled"
      | "rewatching"
    >
  > & {
    loanReturned?: boolean;
    rewatchFromWatchId?: string;
    rewatchDone?: boolean;
  },
) =>
  settleDeferred("library").then(() =>
    typedRequest("/media/entries/{id}", {
      method: "PATCH",
      params: { id: entryId },
      body,
    }),
  );

export const deleteLibraryEntry = (entryId: string): Promise<void> =>
  typedRequest("/media/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

/**
 * A rewatch: a film's that has just ended, or a past one of any title, null
 * when nobody remembers when.
 */
export const addLibraryReplay = (entryId: string, finishedAt?: string | null) =>
  typedRequest("/media/entries/{id}/replays", {
    method: "POST",
    params: { id: entryId },
    body: { finishedAt },
  });

export const deleteLibraryReplay = (replayId: string): Promise<void> =>
  typedRequest("/media/replays/{id}", {
    method: "DELETE",
    params: { id: replayId },
  });

/** `again`: an episode already ticked, seen once more on purpose. */
export const watchEpisode = (episodeId: string, again = false) =>
  typedRequest("/media/episodes/{episodeId}/watches", {
    method: "POST",
    params: { episodeId },
    body: { again },
  });

/** Mark every not-yet-watched episode of a season as watched. */
export const watchSeason = (seasonId: string): Promise<void> =>
  typedRequest("/media/seasons/{seasonId}/watches", {
    method: "POST",
    params: { seasonId },
  });

/** Mark all regular episodes up to and including this one (specials excluded). */
export const watchThrough = (episodeId: string): Promise<void> =>
  typedRequest("/media/episodes/{episodeId}/watch-through", {
    method: "POST",
    params: { episodeId },
  });

/** Undo the most recent watch of an episode (unwatches it at a single watch). */
export const unwatchEpisode = (
  episodeId: string,
): Promise<RemovedEpisodeWatchesDto> =>
  typedRequest("/media/episodes/{episodeId}/watches", {
    method: "DELETE",
    params: { episodeId },
  });

/** One action over hand-picked episodes; the result is what undoing it needs. */
export const batchEpisodeWatches = (
  action: EpisodeWatchBatchAction,
  episodeIds: string[],
): Promise<EpisodeWatchBatchDto> =>
  typedRequest("/media/episodes/watches/batch", {
    method: "POST",
    body: { action, episodeIds },
  });

/** Takes a bulk action back: created viewings go, removed ones return as they were. */
export const undoEpisodeWatches = (body: {
  deleteWatchIds?: string[];
  restore?: EpisodeWatchRestoreBodyDto[];
}): Promise<void> =>
  typedRequest("/media/episodes/watches/undo", { method: "POST", body });

/** Clear every watch (all rewatches included) for every episode of a season. */
export const unwatchSeason = (
  seasonId: string,
): Promise<RemovedEpisodeWatchesDto> =>
  typedRequest("/media/seasons/{seasonId}/watches", {
    method: "DELETE",
    params: { seasonId },
  });

export const getCalendar = () => typedRequest("/library/calendar");

export const bulkUpdateLibraryEntries = (body: BulkUpdateEntriesBody) =>
  typedRequest("/media/entries/bulk", { method: "POST", body });

export const bulkDeleteLibraryEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/media/entries/bulk-delete", { method: "POST", body });
