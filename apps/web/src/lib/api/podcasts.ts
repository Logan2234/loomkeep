import type {
  BulkEntriesTargetBody,
  BulkUpdatePodcastEntriesBody,
  UpdatePodcastEntryDto,
  UpsertPodcastEntryDto,
} from "#lib/api/generated/contracts.js";
import type { PodcastSortKey } from "@loomkeep/shared/contracts";
import type { PodcastStatus } from "@loomkeep/shared/enums";
import { typedRequest } from "./generated/typed-request";
import {
  libraryFilterQuery,
  libraryPageQuery,
  type LibraryFilters,
} from "./query-params";

export const searchPodcasts = (query: string) =>
  typedRequest("/podcasts/search", { query: { q: query } });

type ListPodcastsFilters = LibraryFilters<PodcastStatus, PodcastSortKey>;

export const listPodcasts = (filters: ListPodcastsFilters = {}) =>
  typedRequest("/podcasts", {
    query: { ...libraryFilterQuery(filters), ...libraryPageQuery(filters) },
  });

/** How many entries each status pill would show, for the same filters as `listPodcasts`. */
export const getPodcastStatusCounts = (
  filters: Omit<ListPodcastsFilters, "statuses"> = {},
) =>
  typedRequest("/podcasts/status-counts", {
    query: libraryFilterQuery(filters),
  });

export const getPodcastDetail = (source: string, sourceId: string) =>
  typedRequest("/podcasts/{source}/{sourceId}", {
    params: { source: source.toLowerCase(), sourceId },
  });

export const upsertPodcastEntry = (body: UpsertPodcastEntryDto) =>
  typedRequest("/podcasts", { method: "PUT", body });

export const updatePodcastEntry = (
  entryId: string,
  body: UpdatePodcastEntryDto,
) =>
  typedRequest("/podcasts/entries/{id}", {
    method: "PATCH",
    params: { id: entryId },
    body,
  });

export const deletePodcastEntry = (entryId: string): Promise<void> =>
  typedRequest("/podcasts/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

export const bulkUpdatePodcastEntries = (body: BulkUpdatePodcastEntriesBody) =>
  typedRequest("/podcasts/entries/bulk", { method: "POST", body });

export const bulkDeletePodcastEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/podcasts/entries/bulk-delete", { method: "POST", body });
