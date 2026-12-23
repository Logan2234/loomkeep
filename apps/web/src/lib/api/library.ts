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
  type LoanFilter,
  type MediaFilterStatus,
  type MediaSortKey,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { type MediaType } from "@loomkeep/shared/enums";
import { pageParam } from "./query-params";

import { getLocale } from "../paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

export interface ListLibraryFilters {
  /** Only the entries lent out, or borrowed and to give back. */
  loan?: LoanFilter;
  query?: string;
  favorite?: boolean;
  /** Includes the synthetic "DORMANT" and "GHOST" statuses alongside real `EntryStatus` values. */
  statuses?: MediaFilterStatus[];
  types?: MediaType[];
  /** Only the titles one of the user's streaming services includes. */
  onMyServices?: boolean;
  sort?: MediaSortKey;
  order?: SortOrder;
  page?: number;
}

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

export function listLibrary(filters: ListLibraryFilters = {}) {
  return typedRequest("/media", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      status: filters.statuses,
      type: filters.types,
      services: filters.onMyServices ? "mine" : undefined,
      sort: filters.sort,
      order: filters.order,
      page: pageParam(filters.page),
    },
  });
}

/** What's left to watch among the entries `listLibrary` returns for the same filters. */
export function getLibraryPile(filters: ListLibraryFilters = {}) {
  return typedRequest("/media/pile", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      status: filters.statuses,
      type: filters.types,
      services: filters.onMyServices ? "mine" : undefined,
    },
  });
}

/** How many entries each status pill would show, for the same filters as `listLibrary`. */
export function getLibraryStatusCounts(
  filters: Omit<ListLibraryFilters, "statuses"> = {},
) {
  return typedRequest("/media/status-counts", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      type: filters.types,
      services: filters.onMyServices ? "mine" : undefined,
    },
  });
}

export const upsertLibraryEntry = (body: UpsertEntryDto) =>
  typedRequest("/media", { method: "PUT", body });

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
  > & { loanReturned?: boolean },
) =>
  typedRequest("/media/entries/{id}", {
    method: "PATCH",
    params: { id: entryId },
    body,
  });

export const deleteLibraryEntry = (entryId: string): Promise<void> =>
  typedRequest("/media/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

// Movies only.
export const addLibraryReplay = (entryId: string) =>
  typedRequest("/media/entries/{id}/replays", {
    method: "POST",
    params: { id: entryId },
    body: {},
  });

export const deleteLibraryReplay = (replayId: string): Promise<void> =>
  typedRequest("/media/replays/{id}", {
    method: "DELETE",
    params: { id: replayId },
  });

export const watchEpisode = (episodeId: string) =>
  typedRequest("/media/episodes/{episodeId}/watches", {
    method: "POST",
    params: { episodeId },
    body: {},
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
