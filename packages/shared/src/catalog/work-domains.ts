/**
 * The domains with their own catalogue, library and pages, in display order;
 * BOARDGAMES has none yet.
 */
export const WORK_DOMAINS = [
  "MEDIA",
  "GAMES",
  "BOOKS",
  "MUSIC",
  "PODCASTS",
] as const;
export type WorkDomain = (typeof WORK_DOMAINS)[number];

/** The domains the starter deck deals from. */
export const STARTER_DOMAINS = [
  "MEDIA",
  "GAMES",
  "BOOKS",
  "MUSIC",
  "PODCASTS",
] as const satisfies WorkDomain[];
export type StarterDomain = (typeof STARTER_DOMAINS)[number];
