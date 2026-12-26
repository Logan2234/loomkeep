import { m } from "#lib/paraglide/messages.js";
import { displayLocale, formatDate } from "#lib/ui/format.js";
import { localDateInput } from "./date";

/**
 * A calendar day as the API and the native field write it, "2026-12-26": it
 * compares as text, and is moved in UTC, where no day lasts 23 hours.
 */
export type Day = string;

export type DatePart = "day" | "month" | "year";

export const PART_LENGTH: Record<DatePart, number> = {
  day: 2,
  month: 2,
  year: 4,
};

export const PART_PLACEHOLDER: Record<DatePart, () => string> = {
  day: m.common_date_day_placeholder,
  month: m.common_date_month_placeholder,
  year: m.common_date_year_placeholder,
};

const EARLIEST_YEAR = 1900;

const toDate = (day: Day) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date): Day => date.toISOString().slice(0, 10);

export const monthOf = (day: Day): Day => `${day.slice(0, 7)}-01`;

export function addDays(day: Day, count: number): Day {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}

/** The same day `count` months away, or that month's last one. */
export function addMonths(day: Day, count: number): Day {
  const date = toDate(monthOf(day));
  date.setUTCMonth(date.getUTCMonth() + count);
  const month = toDay(date);
  const wanted = addDays(month, Number(day.slice(8)) - 1);
  if (monthOf(wanted) === month) return wanted;
  date.setUTCMonth(date.getUTCMonth() + 1);
  return addDays(toDay(date), -1);
}

/** The days shown for a month: six whole weeks, so the height never changes. */
export function monthDays(month: Day): Day[] {
  const weekStart = displayLocale() === "en-US" ? 0 : 1;
  const first = monthOf(month);
  const before = (toDate(first).getUTCDay() - weekStart + 7) % 7;
  return Array.from({ length: 42 }, (_, i) => addDays(first, i - before));
}

export const isWithin = (day: Day, min?: Day, max?: Day): boolean =>
  (!min || day >= min) && (!max || day <= max);

export const today = (): Day => localDateInput();

/** The order the reader's language writes a date in. */
export function dateParts(): DatePart[] {
  const written = formatDate("2001-02-03");
  const at = { day: "03", month: "02", year: "2001" };
  return (Object.keys(at) as DatePart[]).sort(
    (a, b) => written.indexOf(at[a]) - written.indexOf(at[b]),
  );
}

/** The day these numbers name, or null when the calendar has none. */
export function dayFrom(parts: Record<DatePart, string>): Day | null {
  const { day, month, year } = parts;
  if (year.length !== 4 || Number(year) < EARLIEST_YEAR) return null;
  const written = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = toDate(written);
  return !Number.isNaN(date.getTime()) && toDay(date) === written
    ? written
    : null;
}

/** Puts the slashes in as a date is typed: "2612" reads "26/12". */
export function typeDate(text: string): string {
  const lengths = dateParts().map((part) => PART_LENGTH[part]);
  const groups = [""];

  for (const character of text) {
    const last = groups.length - 1;
    const isFull = groups[last].length === lengths[last];

    if (/\d/.test(character)) {
      if (!isFull) groups[last] += character;
      else if (last < lengths.length - 1) groups.push(character);
    } else if (groups[last] && !isFull && lengths[last] === 2) {
      groups[last] = groups[last].padStart(2, "0");
    }
  }

  return groups.join("/");
}

/** The day a whole typed date names. */
export function readDate(text: string): Day | null {
  const written = text.split("/");
  const parts = dateParts();
  if (written.length !== parts.length) return null;
  return dayFrom(
    Object.fromEntries(parts.map((part, i) => [part, written[i]])) as Record<
      DatePart,
      string
    >,
  );
}

/** "dd/mm/yyyy", in the reader's order and letters. */
export const datePlaceholder = (): string =>
  dateParts()
    .map((part) => PART_PLACEHOLDER[part]())
    .join("/");
