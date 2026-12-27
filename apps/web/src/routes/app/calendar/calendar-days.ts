import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
import { calendarDayIso } from "#lib/media/calendar-entry.js";
import { m } from "#lib/paraglide/messages.js";
import { DAY_MS, localDateInput } from "#lib/ui/date.js";

export type CalendarFilter =
  "series" | "anime" | "movie" | "game" | "album" | "muted";

/**
 * The chips the user turned on. None is everything; the kinds add up (series
 * and anime), "muted" narrows whatever they keep to the muted shows.
 */
export function matchesFilters(
  entry: CalendarEntryDto,
  selected: ReadonlySet<CalendarFilter>,
): boolean {
  if (selected.has("muted") && !entry.episodeAlertsMuted) return false;
  const kinds = [...selected].filter((f) => f !== "muted");
  return kinds.length === 0 || kinds.some((f) => matchesFilter(entry, f));
}

export function matchesFilter(
  entry: CalendarEntryDto,
  filter: CalendarFilter,
): boolean {
  switch (filter) {
    case "movie":
      return entry.mediaItem?.type === "MOVIE";
    case "series":
      return entry.mediaItem?.type === "SERIES";
    case "anime":
      return entry.mediaItem?.type === "ANIME";
    case "game":
      return entry.game !== null;
    case "album":
      return entry.album !== null;
    case "muted":
      return entry.episodeAlertsMuted;
    default:
      return true;
  }
}

/** "Series", "Film", "Game": what comes out, in a word. */
export function releaseKind(entry: CalendarEntryDto): string {
  if (entry.mediaItem) return MEDIA_TYPE_LABEL[entry.mediaItem.type];
  return entry.album ? m.music_album() : m.game_type();
}

export interface CalendarDay {
  /** Stable across renders: the local date, `YYYY-MM-DD`. */
  key: string;
  /** Local midnight of that day. */
  date: Date;
  /** Days from today: 0 = today, 1 = tomorrow… */
  offset: number;
  items: CalendarEntryDto[];
}

/** Days shown even when empty, so the first week reads as a continuous run. */
export const WEEK_DAYS = 7;

/**
 * Which stretch a day falls in: the strip's seven days, the seven after them,
 * or anything later — a release a month off isn't "next week".
 */
export function calendarBand(offset: number): "week" | "nextWeek" | "later" {
  if (offset < WEEK_DAYS) return "week";
  return offset < 2 * WEEK_DAYS ? "nextWeek" : "later";
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Buckets the (date-sorted) entries by local day. The next {@link WEEK_DAYS}
 * days are always there, empty or not; later days only when something airs.
 */
export function groupByDay(
  entries: CalendarEntryDto[],
  now: Date = new Date(),
): CalendarDay[] {
  const today = startOfDay(now);
  const days = new Map<string, CalendarDay>();

  for (let offset = 0; offset < WEEK_DAYS; offset++) {
    const date = new Date(today);
    date.setDate(today.getDate() + offset);
    days.set(localDateInput(date), {
      key: localDateInput(date),
      date,
      offset,
      items: [],
    });
  }

  for (const entry of entries) {
    const date = startOfDay(new Date(calendarDayIso(entry)));
    const key = localDateInput(date);
    let day = days.get(key);

    if (!day) {
      // Rounded: a DST change makes one day 23 or 25 hours long.
      const offset = Math.round((date.getTime() - today.getTime()) / DAY_MS);
      day = { key, date, offset, items: [] };
      days.set(key, day);
    }

    day.items.push(entry);
  }

  return [...days.values()].sort((a, b) => a.offset - b.offset);
}

export interface CalendarPlan {
  /** What comes out today, if anything does. */
  today: CalendarDay | null;
  /** The rest of the week, day by day, those with nothing left out. */
  week: CalendarDay[];
  /** Past the week, by stretch: each release says its own date. */
  nextWeek: CalendarEntryDto[];
  later: CalendarEntryDto[];
}

/** The days of {@link groupByDay}, as the page lays them out. */
export function calendarPlan(days: CalendarDay[]): CalendarPlan {
  const filled = days.filter((day) => day.items.length > 0);
  const inBand = (band: ReturnType<typeof calendarBand>) =>
    filled.filter((day) => calendarBand(day.offset) === band);
  const week = inBand("week");

  return {
    today: week.find((day) => day.offset === 0) ?? null,
    week: week.filter((day) => day.offset > 0),
    nextWeek: inBand("nextWeek").flatMap((day) => day.items),
    later: inBand("later").flatMap((day) => day.items),
  };
}
