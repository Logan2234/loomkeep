import { Domain, VisibilityFacet } from "@loomkeep/shared/enums";

/**
 * Content domains that actually back a library (and thus a visibility matrix).
 * Excludes the BOARDGAMES placeholder (no tables yet).
 */
export const SOCIAL_DOMAINS: Domain[] = [
  Domain.MEDIA,
  Domain.GAMES,
  Domain.BOOKS,
  Domain.MUSIC,
  Domain.PODCASTS,
];

/** The passive-content facets a user tunes per domain. */
export const SOCIAL_FACETS: VisibilityFacet[] = [
  VisibilityFacet.LIBRARY,
  VisibilityFacet.ACTIVITY,
];
