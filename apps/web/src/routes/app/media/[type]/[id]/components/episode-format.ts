import { m } from "#lib/paraglide/messages.js";
import { DAY_MS } from "#lib/ui/date.js";
import {
  DATE_MEDIUM_OPTIONS,
  formatDate,
  formatNumber,
} from "#lib/ui/format.js";

// Air dates are calendar days, parsed as midnight UTC — read in UTC so they
// never slip to the day before west of Greenwich.
const DAY_UTC: Intl.DateTimeFormatOptions = {
  ...DATE_MEDIUM_OPTIONS,
  timeZone: "UTC",
};

/** An episode the source has no title for goes by its number. */
export const episodeTitle = (episode: {
  title: string | null;
  number: number;
}): string => episode.title ?? `${m.common_episode()} ${episode.number}`;

export function airDateLabel(airDate: string): string {
  return formatDate(airDate, DAY_UTC);
}

/** "8,4" — scores on /10 keep one decimal. */
export const scoreLabel = (score: number) =>
  formatNumber(score, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Shown instead of the watch button while an episode hasn't aired: "Demain"
 * or "Dans 3 jours". Null once aired.
 */
export function upcomingLabel(
  airDate: string | null,
  now: Date,
): string | null {
  if (!airDate) return null;
  const air = new Date(airDate);
  if (air <= now) return null;

  const airDay = new Date(
    air.getUTCFullYear(),
    air.getUTCMonth(),
    air.getUTCDate(),
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((airDay.getTime() - today.getTime()) / DAY_MS);

  if (days <= 0) return null;
  return days === 1 ? m.common_tomorrow() : m.media_airing_in_days({ days });
}
