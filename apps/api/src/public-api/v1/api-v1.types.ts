import type { StatsStatusBucket } from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";

// The public API's own shapes (`/api/v1`), with the classes of `dto/`. They are
// a contract with scripts Loomkeep doesn't control: internal DTOs can change
// freely, these only grow (new optional fields) until a /v2.

/**
 * The domains whose works and history are served. The account's stats also
 * count podcasts, which have no route of their own yet.
 */
export const API_V1_DOMAINS = [
  Domain.MEDIA,
  Domain.GAMES,
  Domain.BOOKS,
  Domain.MUSIC,
] as const;
export type ApiV1Domain = (typeof API_V1_DOMAINS)[number];

/**
 * Library entries are filtered and read by their status normalised across
 * domains (the same buckets as the stats), next to each domain's own status.
 */
export type ApiV1Phase = StatsStatusBucket;

export const API_V1_LIBRARY_SORTS = [
  "added",
  "title",
  "rating",
  "finished",
] as const;
export type ApiV1LibrarySort = (typeof API_V1_LIBRARY_SORTS)[number];

export const API_V1_HISTORY_EVENT_TYPES = [
  "EPISODE_WATCHED",
  "MOVIE_WATCHED",
  "GAME_SESSION",
  "GAME_COMPLETED",
  "BOOK_SESSION",
  "BOOK_FINISHED",
  "ALBUM_LISTENED",
] as const;
export type ApiV1HistoryEventType = (typeof API_V1_HISTORY_EVENT_TYPES)[number];
