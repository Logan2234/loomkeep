import { m } from "#lib/paraglide/messages.js";
import { DAY_MS } from "#lib/ui/date.js";

export type DaySection = "today" | "yesterday" | "week" | "older";

export const DAY_SECTION_TITLE: Record<DaySection, () => string> = {
  today: () => m.common_today(),
  yesterday: () => m.common_yesterday(),
  week: () => m.notif_day_week(),
  older: () => m.notif_day_older(),
};

/** Which section of the page an entry falls in, by the viewer's local day. */
export function daySection(iso: string, now = new Date()): DaySection {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.ceil(
    (startOfToday.getTime() - new Date(iso).getTime()) / DAY_MS,
  );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days <= 7) return "week";
  return "older";
}

/** Consecutive entries grouped by section, newest first as they came. */
export function groupByDay<T extends { createdAt: string }>(
  entries: T[],
  now = new Date(),
): { section: DaySection; entries: T[] }[] {
  const groups: { section: DaySection; entries: T[] }[] = [];

  for (const entry of entries) {
    const section = daySection(entry.createdAt, now);
    const last = groups.at(-1);
    if (last?.section === section) last.entries.push(entry);
    else groups.push({ section, entries: [entry] });
  }

  return groups;
}
