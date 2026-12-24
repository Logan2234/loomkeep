import { HOUR_MS } from "../common/date.util";

/**
 * Median time to close a report, in hours (one decimal). The median rather
 * than the mean: a single report forgotten for three weeks shouldn't make the
 * queue look neglected when everything else is handled the same day.
 */
export function medianResolutionHours(
  closed: { createdAt: Date; resolvedAt: Date }[],
): number | null {
  if (closed.length === 0) return null;

  const durations = closed
    .map((r) => r.resolvedAt.getTime() - r.createdAt.getTime())
    .sort((a, b) => a - b);

  const mid = Math.floor(durations.length / 2);
  const ms =
    durations.length % 2 === 1
      ? durations[mid]
      : (durations[mid - 1] + durations[mid]) / 2;

  return Math.round((ms / HOUR_MS) * 10) / 10;
}

/**
 * Share (0-100) of closed reports that were acted on. Pending reports carry no
 * verdict, so they are excluded from the denominator entirely — counting them
 * as "unfounded" would make a busy queue look like a wave of false reports.
 */
export function foundedPercent(
  resolved: number,
  dismissed: number,
): number | null {
  const closed = resolved + dismissed;
  return closed === 0 ? null : Math.round((resolved / closed) * 100);
}
