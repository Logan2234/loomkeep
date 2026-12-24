import { DAY_MS } from "#lib/ui/date.js";

const NEW_BADGE_DAYS = 21;

const SHIPPED = {
  "csv-import": "2026-12-13",
  "member-search": "2026-12-12",
  "data-overview": "2026-12-10",
  "creator-search": "2026-12-10",
  "game-addons": "2026-12-09",
  "subscriptions-bilan": "2026-12-07",
  "admin-announcement": "2026-12-06",
  "discussion-preview": "2026-12-05",
  "instance-identity": "2026-12-05",
  "profile-figures": "2026-11-27",
  "country-map": "2026-11-25",
  "arr-feeds": "2026-11-25",
  "upgrade-notes": "2026-11-24",
  "listen-links": "2026-11-23",
  "instance-domains": "2026-11-22",
};

export type FeatureBadgeKey = keyof typeof SHIPPED;

export function isFeatureNew(key: FeatureBadgeKey): boolean {
  const shippedAt = SHIPPED[key];
  return !!shippedAt && isRecentlyShipped(shippedAt, Date.now());
}

/**
 * Whether a `YYYY-MM-DD` ship date still earns its badge at `now`. The date
 * starts at the viewer's midnight: a bare date parses as UTC's, which hid
 * the badge for the first hour of its day in France.
 */
export function isRecentlyShipped(shippedAt: string, now: number): boolean {
  const shippedDay = new Date(`${shippedAt}T00:00:00`).getTime();
  const ageDays = (now - shippedDay) / DAY_MS;
  return ageDays >= 0 && ageDays < NEW_BADGE_DAYS;
}
