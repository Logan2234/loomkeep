const NEW_BADGE_DAYS = 21;

const SHIPPED = {
  "profile-preview": "2026-12-09",
  "game-addons": "2026-12-09",
  "game-franchises": "2026-12-10",
  "game-studios": "2026-12-09",
  "my-services": "2026-12-07",
  "subscriptions-bilan": "2026-12-07",
  "admin-announcement": "2026-12-06",
  "chat-quote-reply": "2026-12-05",
  "discussion-preview": "2026-12-05",
  "instance-identity": "2026-12-05",
  "profile-figures": "2026-11-27",
  "invite-link": "2026-11-25",
  "country-map": "2026-11-25",
  "arr-feeds": "2026-11-25",
  loans: "2026-11-24",
  "game-languages": "2026-11-24",
  "upgrade-notes": "2026-11-24",
  "game-stores": "2026-11-23",
  "listen-links": "2026-11-23",
  "episode-ratings": "2026-11-23",
  "instance-domains": "2026-11-22",
  "admin-user-page": "2026-11-22",
  "free-to-read": "2026-11-22",
  premieres: "2026-11-19",
  "instance-count": "2026-11-19",
  "admin-import-alert": "2026-11-18",
  "studio-pages": "2026-11-17",
  "creator-pages": "2026-11-10",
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
  const ageDays = (now - shippedDay) / 86_400_000;
  return ageDays >= 0 && ageDays < NEW_BADGE_DAYS;
}
