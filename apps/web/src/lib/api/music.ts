import type {
  BulkEntriesTargetBody,
  BulkUpdateMusicEntriesBody,
  UpdateMusicEntryDto,
  UpsertMusicEntryDto,
} from "#lib/api/generated/contracts.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import {
  type LoanFilter,
  type MusicSortKey,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { type MusicStatus } from "@loomkeep/shared/enums";
import { pageParam } from "./query-params";

import { typedRequest } from "./generated/typed-request";

export const searchMusic = (query: string) =>
  typedRequest("/music/search", { query: { q: query } });

export interface ListMusicFilters {
  /** Only the entries lent out, or borrowed and to give back. */
  loan?: LoanFilter;
  query?: string;
  favorite?: boolean;
  statuses?: MusicStatus[];
  /** The release types kept (Album, EP, Single…). */
  albumTypes?: string[];
  sort?: MusicSortKey;
  order?: SortOrder;
  page?: number;
}

export function listMusic(filters: ListMusicFilters = {}) {
  return typedRequest("/music", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      status: filters.statuses,
      type: filters.albumTypes,
      sort: filters.sort,
      order: filters.order,
      page: pageParam(filters.page),
    },
  });
}

/** What's left in the pile among the entries `listMusic` returns for the same filters. */
export function getMusicPile(filters: ListMusicFilters = {}) {
  return typedRequest("/music/pile", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      status: filters.statuses,
      type: filters.albumTypes,
    },
  });
}

/** How many entries each status pill would show, for the same filters as `listMusic`. */
export function getMusicStatusCounts(
  filters: Omit<ListMusicFilters, "statuses"> = {},
) {
  return typedRequest("/music/status-counts", {
    query: {
      lang: getLocale(),
      q: filters.query,
      favorite: filters.favorite ? "true" : undefined,
      loan: filters.loan,
      type: filters.albumTypes,
    },
  });
}

/** What the instance already stores about an album (see getStoredBookDetail). */
export const getStoredMusicDetail = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}/stored", {
    params: { source: source.toLowerCase(), sourceId },
  }).then((r) => r.detail);

export const getMusicDetail = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}", {
    params: { source: source.toLowerCase(), sourceId },
  });

/** The album's Wikipedia introduction, in the reader's language if any. */
export const getMusicWikipedia = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}/wikipedia", {
    params: { source: source.toLowerCase(), sourceId },
    query: { lang: getLocale() },
  }).then((r) => r.summary);

/** Each track's credits (MUS-41), keyed by recording. */
export const getMusicTrackCredits = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}/track-credits", {
    params: { source: source.toLowerCase(), sourceId },
  }).then((r) => r.tracks);

/** Same-artist albums and archived covers, below the fold of an album page. */
export const getMusicExtras = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}/extras", {
    params: { source: source.toLowerCase(), sourceId },
  });

/** The album's artist's studio albums, with the viewer's statuses (MUS-32). */
export const getMusicDiscography = (source: string, sourceId: string) =>
  typedRequest("/music/{source}/{sourceId}/discography", {
    params: { source: source.toLowerCase(), sourceId },
  });

/** The album a scanned disc's barcode belongs to, and the disc's format (MUS-70). */
export const findMusicByBarcode = (code: string) =>
  typedRequest("/music/barcode/{code}", { params: { code } });

/** The library's artists and their progress (MUS-32). */
export const getLibraryArtists = () => typedRequest("/music/artists");

export const upsertMusicEntry = (body: UpsertMusicEntryDto) =>
  typedRequest("/music", { method: "PUT", body });

export const updateMusicEntry = (entryId: string, body: UpdateMusicEntryDto) =>
  typedRequest("/music/entries/{id}", {
    method: "PATCH",
    params: { id: entryId },
    body,
  });

export const deleteMusicEntry = (entryId: string): Promise<void> =>
  typedRequest("/music/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

export const bulkUpdateMusicEntries = (body: BulkUpdateMusicEntriesBody) =>
  typedRequest("/music/entries/bulk", { method: "POST", body });

export const bulkDeleteMusicEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/music/entries/bulk-delete", { method: "POST", body });

/** Logs a listen of an album beyond its first one. */
export const addMusicRelisten = (entryId: string) =>
  typedRequest("/music/entries/{id}/relistens", {
    method: "POST",
    params: { id: entryId },
    body: {},
  });

export const deleteMusicRelisten = (relistenId: string): Promise<void> =>
  typedRequest("/music/relistens/{id}", {
    method: "DELETE",
    params: { id: relistenId },
  });

/** Stars or unstars a track of an album in the library (private). */
export const setMusicFavoriteTrack = (
  entryId: string,
  recordingId: string,
  title: string,
  starred: boolean,
): Promise<void> =>
  starred
    ? typedRequest("/music/entries/{id}/favorite-tracks/{recordingId}", {
        method: "PUT",
        params: { id: entryId, recordingId },
        body: { title },
      })
    : typedRequest("/music/entries/{id}/favorite-tracks/{recordingId}", {
        method: "DELETE",
        params: { id: entryId, recordingId },
      });

/** Takes back the first listen: the oldest relisten takes its place. */
export const removeMusicFirstListen = (entryId: string) =>
  typedRequest("/music/entries/{id}/first-listen", {
    method: "DELETE",
    params: { id: entryId },
  });
