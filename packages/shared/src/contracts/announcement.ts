/**
 * What the site-wide announcement strip can say. `custom` carries the
 * operator's own text, one entry per language; the others are translated by
 * the web, so each reader gets their language.
 */
export const ANNOUNCEMENT_TEMPLATES = [
  "maintenance_scheduled",
  "degraded_service",
  "work_in_progress",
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
