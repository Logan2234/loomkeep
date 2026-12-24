import { m } from "#lib/paraglide/messages.js";
import { DAY_MS } from "#lib/ui/date.js";
import { formatDate } from "#lib/ui/format.js";

/** What a work's progress says, and how full its bar is. */
export interface WorkProgressWords {
  title: string;
  text: string | null;
  /** 0 to 1; null when the work has no bar. */
  share: number | null;
  done: boolean;
  /** The end of the bar still to air, 0 to 1. */
  waiting: number;
}

export const sentences = (...parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(" ") || null;

/** "2 February", with its year when it isn't this one. */
export function dayLabel(day: string | Date, now: Date): string {
  const date = new Date(
    typeof day === "string" ? `${day.slice(0, 10)}T12:00:00` : day,
  );
  return formatDate(date, {
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function daysUntil(day: string, now: Date): number {
  const date = new Date(`${day.slice(0, 10)}T12:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.round((date.getTime() - today.getTime()) / DAY_MS);
}

export const countdownLabel = (days: number): string =>
  days <= 0
    ? m.common_today()
    : days === 1
      ? m.common_tomorrow()
      : m.media_airing_in_days({ days });

/** "in 5 months", from the first viewing to the last; null under two days. */
export function spanLabel(from: string, to: string): string | null {
  const days = Math.round(
    (new Date(to).getTime() - new Date(from).getTime()) / DAY_MS,
  );
  if (days < 2) return null;
  if (days < 60) return m.work_took_days({ count: days });
  const months = Math.round(days / 30.4);
  return months < 24
    ? m.work_took_months({ count: months })
    : m.work_took_years({ count: Math.round(months / 12) });
}
