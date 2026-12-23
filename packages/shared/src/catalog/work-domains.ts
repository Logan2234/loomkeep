/**
 * The domains with their own catalogue, library and pages, in display order;
 * PODCASTS and BOARDGAMES have none yet.
 */
export const WORK_DOMAINS = ["MEDIA", "GAMES", "BOOKS", "MUSIC"] as const;
export type WorkDomain = (typeof WORK_DOMAINS)[number];
