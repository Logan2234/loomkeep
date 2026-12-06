/**
 * What the site-wide announcement strip can say. `maintenance_scheduled` and
 * `degraded_service` are translated by the web, so each reader gets their
 * language; `custom` carries the operator's own text, one entry per language.
 */
export const ANNOUNCEMENT_TEMPLATES = [
  "maintenance_scheduled",
  "degraded_service",
  "custom",
] as const;
export type AnnouncementTemplate = (typeof ANNOUNCEMENT_TEMPLATES)[number];

export const ANNOUNCEMENT_SEVERITIES = ["info", "warning"] as const;
export type AnnouncementSeverity = (typeof ANNOUNCEMENT_SEVERITIES)[number];

/** `app` is everything under /app; `public` the rest of the site. */
export const ANNOUNCEMENT_PLACEMENTS = ["public", "app", "all"] as const;
export type AnnouncementPlacement = (typeof ANNOUNCEMENT_PLACEMENTS)[number];

export const ANNOUNCEMENT_MAX_LENGTH = {
  text: 280,
  href: 500,
} as const;

/** How often an open page asks whether the announcement changed. */
export const ANNOUNCEMENT_REFRESH_SECONDS = 120;
