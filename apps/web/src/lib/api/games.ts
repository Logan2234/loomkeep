import type {
  BulkEntriesTargetBody,
  BulkUpdateGameEntriesBody,
  CreateGameSessionDto,
  SetGameEntryAddonDto,
  UpdateGameEntryDto,
  UpdateGameSessionDto,
  UpsertGameEntryDto,
} from "#lib/api/generated/contracts.js";
import {
  type GameSortKey,
  type LibrarySagaSort,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import type { GameStatus } from "@loomkeep/shared/enums";
import {
  libraryFilterQuery,
  libraryPageQuery,
  type LibraryFilters,
} from "./query-params";

import { settleDeferred } from "#lib/ui/deferred-action.js";
import { typedRequest } from "./generated/typed-request";

export const searchGames = (query: string) =>
  typedRequest("/games/search", { query: { q: query } });

export interface ListGamesFilters extends LibraryFilters<
  GameStatus,
  GameSortKey
> {
  /** The platforms played on. */
  platforms?: string[];
}

const gamesFilterQuery = (filters: ListGamesFilters) => ({
  ...libraryFilterQuery(filters),
  platform: filters.platforms,
});

export const listGames = (filters: ListGamesFilters = {}) =>
  typedRequest("/games", {
    query: { ...gamesFilterQuery(filters), ...libraryPageQuery(filters) },
  });

/** The platforms the user plays on, for the library's platform filter. */
export const listGamePlatforms = () => typedRequest("/games/platforms");

/** What's left in the pile among the entries `listGames` returns for the same filters. */
export const getGamesPile = (filters: ListGamesFilters = {}) =>
  typedRequest("/games/pile", { query: gamesFilterQuery(filters) });

/** How many entries each status pill would show, for the same filters as `listGames`. */
export function getGameStatusCounts(
  filters: Omit<ListGamesFilters, "statuses"> = {},
) {
  return typedRequest("/games/status-counts", {
    query: gamesFilterQuery(filters),
  });
}

/** What the instance already stores about a game (see getStoredBookDetail). */
export const getStoredGameDetail = (source: string, sourceId: string) =>
  typedRequest("/games/{source}/{sourceId}/stored", {
    params: { source: source.toLowerCase(), sourceId },
  }).then((r) => r.detail);

export const getGameDetail = (source: string, sourceId: string) =>
  typedRequest("/games/{source}/{sourceId}", {
    params: { source: source.toLowerCase(), sourceId },
  });

export const upsertGameEntry = (body: UpsertGameEntryDto) =>
  settleDeferred("library").then(() =>
    typedRequest("/games", { method: "PUT", body }),
  );

export const updateGameEntry = (entryId: string, body: UpdateGameEntryDto) =>
  settleDeferred("library").then(() =>
    typedRequest("/games/entries/{id}", {
      method: "PATCH",
      params: { id: entryId },
      body,
    }),
  );

export const deleteGameEntry = (entryId: string): Promise<void> =>
  typedRequest("/games/entries/{id}", {
    method: "DELETE",
    params: { id: entryId },
  });

export const getGameSessions = (entryId: string, page = 1) =>
  typedRequest("/games/entries/{id}/sessions", {
    params: { id: entryId },
    query: { page: String(page) },
  });

export const createGameSession = (
  entryId: string,
  body: CreateGameSessionDto,
) =>
  typedRequest("/games/entries/{id}/sessions", {
    method: "POST",
    params: { id: entryId },
    body,
  });

export const updateGameSession = (
  sessionId: string,
  body: UpdateGameSessionDto,
) =>
  typedRequest("/games/sessions/{id}", {
    method: "PATCH",
    params: { id: sessionId },
    body,
  });

export const deleteGameSession = (sessionId: string): Promise<void> =>
  typedRequest("/games/sessions/{id}", {
    method: "DELETE",
    params: { id: sessionId },
  });

/** The add-ons of a library game the player owns (CRE-10). */
export const getGameAddons = (entryId: string) =>
  typedRequest("/games/entries/{id}/addons", { params: { id: entryId } });

export const setGameAddon = (
  entryId: string,
  sourceId: string,
  body: SetGameEntryAddonDto,
) =>
  typedRequest("/games/entries/{id}/addons/{sourceId}", {
    method: "PUT",
    params: { id: entryId, sourceId },
    body,
  });

export const removeGameAddon = (
  entryId: string,
  sourceId: string,
): Promise<void> =>
  typedRequest("/games/entries/{id}/addons/{sourceId}", {
    method: "DELETE",
    params: { id: entryId, sourceId },
  });

export const bulkUpdateGameEntries = (body: BulkUpdateGameEntriesBody) =>
  typedRequest("/games/entries/bulk", { method: "POST", body });

export const bulkDeleteGameEntries = (body: BulkEntriesTargetBody) =>
  typedRequest("/games/entries/bulk-delete", { method: "POST", body });

/** The series a game is a main game of, each game with the player's status. */
export const getGameSaga = (sourceId: string) =>
  typedRequest("/games/{source}/{sourceId}/saga", {
    params: { source: "igdb", sourceId },
  });

export interface GameSagaFilters {
  query?: string;
  sort?: LibrarySagaSort;
  order?: SortOrder;
}

/** The player's series: in progress, waiting on an announced game, finished. */
export const listGameSagas = (filters: GameSagaFilters = {}) =>
  typedRequest("/games/sagas", {
    query: {
      q: filters.query || undefined,
      sort: filters.sort,
      order: filters.order,
    },
  });
