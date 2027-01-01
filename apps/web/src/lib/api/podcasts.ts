import type {
  BulkEntriesTargetBody,
  BulkUpdatePodcastEntriesBody,
  EpisodeListensBatchDto,
  UndoEpisodeListensDto,
  UpdatePodcastEntryDto,
  UpsertPodcastEntryDto,
} from "#lib/api/generated/contracts.js";
import { settleDeferred } from "#lib/ui/deferred-action.js";
import type {
  PodcastBacklogFilter,
  PodcastSortKey,
} from "@loomkeep/shared/contracts";
import type { PodcastStatus } from "@loomkeep/shared/enums";
import { typedRequest } from "./generated/typed-request";
import {
  libraryFilterQuery,
  libraryPageQuery,
  type LibraryFilters,
} from "./query-params";

export const searchPodcasts = (query: string) =>
  typedRequest("/podcasts/search", { query: { q: query } });

interface ListPodcastsFilters extends LibraryFilters<
  PodcastStatus,
  PodcastSortKey
> {
  /** Only the shows with episodes waiting, or with none. */
  backlog?: PodcastBacklogFilter;
}

const podcastFilterQuery = (filters: ListPodcastsFilters) => ({
  ...libraryFilterQuery(filters),
  backlog: filters.backlog,
});

export const listPodcasts = (filters: ListPodcastsFilters = {}) =>
  typedRequest("/podcasts", {
    query: { ...podcastFilterQuery(filters), ...libraryPageQuery(filters) },
  });

/** How many entries each status pill would show, for the same filters as `listPodcasts`. */
export const getPodcastStatusCounts = (
  filters: Omit<ListPodcastsFilters, "statuses"> = {},
) =>
  typedRequest("/podcasts/status-counts", {
    query: podcastFilterQuery(filters),
  });

/** What waits across the entries `listPodcasts` returns for the same filters. */
export const getPodcastBacklog = (
  filters: Omit<ListPodcastsFilters, "backlog"> = {},
) => typedRequest("/podcasts/backlog", { query: libraryFilterQuery(filters) });

/** The shows with episodes waiting, the freshest one first. */
export const listPodcastsToListen = () => typedRequest("/podcasts/to-listen");

export const getPodcastDetail = (source: string, sourceId: string) =>
  typedRequest("/podcasts/{source}/{sourceId}", {
    params: { source: source.toLowerCase(), sourceId },
  });

export const upsertPodcastEntry = (body: UpsertPodcastEntryDto) =>
  settleDeferred("library").then(() =>
    typedRequest("/podcasts", { method: "PUT", body }),
  );

export const updatePodcastEntry = (
  entryId: string,
  body: UpdatePodcastEntryDto,
) =>
  settleDeferred("library").then(() =>
    typedRequest("/podcasts/entries/{id}", {
      method: "PATCH",
      params: { id: entryId },
      body,
    }),
  );

export const deletePodcastEntry = (entryId: string): Promise<void> =>
  typedRequest("/podcasts/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

export const bulkUpdatePodcastEntries = (body: BulkUpdatePodcastEntriesBody) =>
  typedRequest("/podcasts/entries/bulk", { method: "POST", body });

export const bulkDeletePodcastEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/podcasts/entries/bulk-delete", { method: "POST", body });

/** Short pages: the reviews and the discussion come after the list. */
const EPISODES_PER_PAGE = 20;

export const getPodcastProgress = (source: string, sourceId: string) =>
  typedRequest("/podcasts/{source}/{sourceId}/progress", {
    params: { source: source.toLowerCase(), sourceId },
  });

export const listPodcastEpisodes = (
  source: string,
  sourceId: string,
  filters: {
    order: "asc" | "desc";
    unheard: boolean;
    favorite: boolean;
    page: number;
  },
) =>
  typedRequest("/podcasts/{source}/{sourceId}/episodes", {
    params: { source: source.toLowerCase(), sourceId },
    query: {
      order: filters.order,
      unheard: filters.unheard ? "true" : undefined,
      favorite: filters.favorite ? "true" : undefined,
      page: String(filters.page),
      limit: String(EPISODES_PER_PAGE),
    },
  });

export const setPodcastFavoriteEpisode = (
  episodeId: string,
  favorite: boolean,
) =>
  typedRequest("/podcasts/episodes/{episodeId}/favorite", {
    method: favorite ? "PUT" : "DELETE",
    params: { episodeId },
  });

export const batchEpisodeListens = (body: EpisodeListensBatchDto) =>
  typedRequest("/podcasts/episodes/listens/batch", { method: "POST", body });

/** Everything out up to this episode, itself included. */
export const listenThrough = (episodeId: string) =>
  typedRequest("/podcasts/episodes/{episodeId}/listen-through", {
    method: "POST",
    params: { episodeId },
  });

export const undoEpisodeListens = (body: UndoEpisodeListensDto) =>
  typedRequest("/podcasts/episodes/listens/undo", { method: "POST", body });
