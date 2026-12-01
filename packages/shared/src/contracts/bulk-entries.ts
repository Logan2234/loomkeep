/** Explicit picks a bulk action accepts at most; past that, target the filters instead. */
export const BULK_ENTRIES_MAX_IDS = 500;

/**
 * The statuses a bulk action can set on media. A media status is derived
 * from its viewings: "planned" or "in progress" would mean erasing them, so
 * only completing (every aired episode, or the movie) and dropping are offered.
 */
export const MEDIA_BULK_STATUSES = ["COMPLETED", "DROPPED"] as const;
