/**
 * The statuses a bulk action can set on media. A media status is derived
 * from its viewings: "planned" or "in progress" would mean erasing them, so
 * only completing (every aired episode, or the movie), rewatching a series
 * caught up with and dropping are offered.
 */
export const MEDIA_BULK_STATUSES = [
  "COMPLETED",
  "REWATCHING",
  "DROPPED",
] as const;
