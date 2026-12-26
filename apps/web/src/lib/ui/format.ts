import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale, isLocale } from "#lib/paraglide/runtime.js";
import { regionalLocale } from "@loomkeep/shared/catalog";

const resolveLocale = (locale?: string) =>
  locale ?? regionalLocale(auth.user?.locale ?? getLocale());

/** The locale dates and numbers are written in, region included. */
export const displayLocale = (): string => resolveLocale();

function messageLocale(locale: string) {
  const language = new Intl.Locale(locale).language;
  return isLocale(language) ? language : getLocale();
}

const dateTimeFormatCache = new Map<string, Intl.DateTimeFormat>();

function getDateTimeFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = dateTimeFormatCache.get(key);

  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    dateTimeFormatCache.set(key, fmt);
  }

  return fmt;
}

const numberFormatCache = new Map<string, Intl.NumberFormat>();

function getNumberFormat(
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = numberFormatCache.get(key);

  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberFormatCache.set(key, fmt);
  }

  return fmt;
}

/** Default `formatDate` shape, e.g. "03/01/2026". */
const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
};

/** e.g. "3 janvier 2026". */
export const DATE_LONG_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "long",
  year: "numeric",
};

/** e.g. "3 janv. 2026" — for revision/episode lists. */
export const DATE_MEDIUM_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

/** e.g. "janvier 2026" — for a month-granularity date (release date, "membre depuis"). */
export const MONTH_YEAR_OPTIONS: Intl.DateTimeFormatOptions = {
  month: "long",
  year: "numeric",
};

/** e.g. "janv." — for chart axis labels / table headers. */
export const MONTH_SHORT_OPTIONS: Intl.DateTimeFormatOptions = {
  month: "short",
};

/** e.g. "3 janvier 2026 à 14:32" — for a relative-time hover tooltip. */
export const DATETIME_LONG_OPTIONS: Intl.DateTimeFormatOptions = {
  dateStyle: "long",
  timeStyle: "short",
};

/** e.g. "03/01/2026 14:32" — for compact tabular date+time. */
export const DATETIME_NUMERIC_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a date as e.g. "03/01/2026" by default. Accepts an ISO string or a
 * `Date`. A bare "YYYY-MM-DD" (a release date, a birth date) is a calendar
 * day, not an instant: it is read in UTC, where it was parsed, so it never
 * shows as the day before west of Greenwich.
 */
export const formatDate = (
  date: string | Date,
  options: Intl.DateTimeFormatOptions = DATE_OPTIONS,
  locale?: string,
): string =>
  getDateTimeFormat(
    resolveLocale(locale),
    typeof date === "string" && CALENDAR_DAY.test(date)
      ? { ...options, timeZone: "UTC" }
      : options,
  ).format(new Date(date));

/** Formats a "YYYY-MM" month, e.g. "janv." by default. */
export const formatMonth = (yearMonth: string, locale?: string): string =>
  formatDate(`${yearMonth}-01`, MONTH_SHORT_OPTIONS, locale);

/** Formats a date as a time, e.g. "14:32" by default. Accepts an ISO string or a `Date`. */
export function formatTime(
  date: string | Date,
  options: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" },
  locale?: string,
): string {
  return getDateTimeFormat(resolveLocale(locale), options).format(
    new Date(date),
  );
}

/** Formats a date as a date + time, e.g. "3 janv. 2026, 14:32" by default. Accepts an ISO string or a `Date`. */
export function formatDateTime(
  date: string | Date,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  },
  locale?: string,
): string {
  return getDateTimeFormat(resolveLocale(locale), options).format(
    new Date(date),
  );
}

/** A country's name from its ISO 3166-1 code ("BE" → "Belgique"), the code itself if unknown. */
export function formatRegion(code: string, locale?: string): string {
  try {
    return (
      new Intl.DisplayNames([resolveLocale(locale)], { type: "region" }).of(
        code,
      ) ?? code
    );
  } catch {
    return code;
  }
}

/** e.g. "42 %" — rounded percentage. */
export const PERCENT_OPTIONS: Intl.NumberFormatOptions = {
  style: "percent",
  maximumFractionDigits: 0,
};

/** Formats a number, plain grouped notation by default (e.g. "12 345"). */
export function formatNumber(
  value: number,
  options: Intl.NumberFormatOptions = {},
  locale?: string,
): string {
  return getNumberFormat(resolveLocale(locale), options).format(value);
}

/** A /10 rating, with its half point when it has one ("7,5" in French). */
export function formatRating(value: number, locale?: string): string {
  return formatNumber(value, { maximumFractionDigits: 1 }, locale);
}

/** A badge's count, cut past what it has room for: "9+", "99+". */
export const cappedCount = (count: number, max: 9 | 99): string =>
  count > max ? `${max}+` : String(count);

/** Compact technical duration with locale-aware decimals. */
export function formatDurationMs(ms: number, locale?: string): string {
  if (ms < 1000) return `${formatNumber(ms, {}, locale)} ms`;
  if (ms < 60_000)
    return `${formatNumber(ms / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale)} s`;
  const seconds = Math.round(ms / 1000);
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} s` : ""}`;
}

/**
 * A length in minutes as a Séance timecode (DESIGN.md): "48:00" under an
 * hour, "2:46:00" from an hour up. Locale-independent on purpose — the
 * timecode is a visual device, not a sentence.
 */
export function formatRuntimeTimecode(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = String(rounded % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${mins}:00` : `${mins}:00`;
}

/** A length in minutes as people say it: "45 min", "2 h", "2 h 49". */
export function formatRuntime(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  if (hours === 0 || rounded % 60 === 0) return formatHours(rounded);

  return m.media_runtime_hours(
    { hours, minutes: String(rounded % 60).padStart(2, "0") },
    { locale: messageLocale(resolveLocale()) },
  );
}

const relativeTimeFormatCache = new Map<string, Intl.RelativeTimeFormat>();

function getRelativeTimeFormat(locale: string): Intl.RelativeTimeFormat {
  let fmt = relativeTimeFormatCache.get(locale);

  if (!fmt) {
    fmt = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    relativeTimeFormatCache.set(locale, fmt);
  }

  return fmt;
}

/**
 * Compact relative time, e.g. "il y a 2 h", "hier". Falls back to an absolute
 * date past a week, where "il y a 9 j" reads worse than the plain date.
 */
export function formatRelative(iso: string, locale?: string): string {
  const then = new Date(iso).getTime();
  const diffSec = Math.round((then - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const resolved = resolveLocale(locale);

  if (abs < 60) {
    return m.common_just_now({}, { locale: messageLocale(resolved) });
  }

  const relFmt = getRelativeTimeFormat(resolved);
  if (abs < 3600) return relFmt.format(Math.round(diffSec / 60), "minute");
  if (abs < 86_400) return relFmt.format(Math.round(diffSec / 3600), "hour");
  if (abs < 604_800) return relFmt.format(Math.round(diffSec / 86_400), "day");
  return formatDate(iso, DATE_OPTIONS, resolved);
}

const AGE_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
};
const AGE_UNITS: [seconds: number, unit: "minute" | "hour" | "day"][] = [
  [86_400, "day"],
  [3600, "hour"],
  [60, "minute"],
];

/** How long ago in the fewest letters: "12 min", "3 h", then the date. */
export function formatAge(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return m.common_just_now();
  if (seconds >= 604_800) return formatDate(iso, AGE_DATE_OPTIONS);
  const [size, unit] = AGE_UNITS.find(([size]) => seconds >= size)!;
  return formatNumber(Math.floor(seconds / size), {
    style: "unit",
    unit,
    // "Short" is still "4 days" in English and "4 giorni" in Italian, while
    // "narrow" glues the French together ("12min").
    unitDisplay: resolveLocale().startsWith("fr") ? "short" : "narrow",
  });
}

/**
 * A `Retry-After` delay as a phrase, e.g. "dans 1 heure", "in 5 minutes".
 *
 * Rounds *up* to the largest unit that fits: telling someone to come back in
 * "3600 s" is technically right and practically useless, and rounding down
 * would send them back before the window actually reopens.
 */
export function formatRetryDelay(seconds: number, locale?: string): string {
  const relFmt = getRelativeTimeFormat(resolveLocale(locale));

  if (seconds >= 3600) return relFmt.format(Math.ceil(seconds / 3600), "hour");
  if (seconds >= 60) return relFmt.format(Math.ceil(seconds / 60), "minute");
  return relFmt.format(Math.max(1, Math.ceil(seconds)), "second");
}

/**
 * A length in minutes as a rounded reading figure, e.g. "45 min", "2,5 h",
 * "41 h", "1 240 h" — for estimates and totals, where a timecode's false
 * precision would mislead. Half-hours under 10 h, whole hours above.
 */
export function formatHours(minutes: number): string {
  const { value, unit } = hoursParts(minutes);
  return `${value} ${unit}`;
}

/** {@link formatHours} split in two, for a figure set apart from its unit. */
export function hoursParts(minutes: number): { value: string; unit: string } {
  const locale = resolveLocale();
  const options = { locale: messageLocale(locale) };

  if (minutes < 60) {
    return {
      value: formatNumber(Math.round(minutes), {}, locale),
      unit: m.common_minutes_short({}, options),
    };
  }

  const hours = minutes / 60;
  const rounded = hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours);
  return {
    value: formatNumber(rounded, { maximumFractionDigits: 1 }, locale),
    unit: m.common_hours_short({}, options),
  };
}

/** Byte size in the largest unit that keeps it readable, e.g. "218 Mo", "1,4 Go". */
export function formatBytes(bytes: number): string {
  const locale = resolveLocale();
  const options = { locale: messageLocale(locale) };
  const units = [
    m.common_byte_short({}, options),
    m.common_kilobyte_short({}, options),
    m.common_megabyte_short({}, options),
    m.common_gigabyte_short({}, options),
  ];

  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }

  const decimals = unit > 0 && value < 10 ? 1 : 0;
  const number = formatNumber(
    value,
    {
      useGrouping: false,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    },
    locale,
  );
  return `${number} ${units[unit]}`;
}

/** Metadata parts joined with a middle dot ("Film · 2024"), skipping empty ones. */
export function presentParts(
  ...parts: (string | number | null | undefined)[]
): string[] {
  return parts
    .filter((part) => part !== null && part !== undefined && part !== "")
    .map(String);
}

export function joinMeta(
  ...parts: (string | number | null | undefined)[]
): string {
  return presentParts(...parts).join(" · ");
}

export function formatPercent(
  percent: number,
  options: Intl.NumberFormatOptions = {},
  locale?: string,
): string {
  return formatNumber(
    percent / 100,
    { style: "percent", maximumFractionDigits: 1, ...options },
    locale,
  );
}

const languageDisplayCache = new Map<string, Intl.DisplayNames>();

export function formatLanguage(code: string, locale?: string): string {
  const resolved = resolveLocale(locale);
  let formatter = languageDisplayCache.get(resolved);

  if (!formatter) {
    formatter = new Intl.DisplayNames([resolved], { type: "language" });
    languageDisplayCache.set(resolved, formatter);
  }

  return formatter.of(code) ?? code;
}

export function percentParts(
  percent: number,
  locale?: string,
): { value: string; unit: string } {
  const parts = getNumberFormat(resolveLocale(locale), {
    style: "percent",
    maximumFractionDigits: 1,
  }).formatToParts(percent / 100);
  return {
    value: parts
      .filter((part) => part.type !== "percentSign" && part.type !== "literal")
      .map((part) => part.value)
      .join(""),
    unit: parts
      .filter((part) => part.type === "percentSign")
      .map((part) => part.value)
      .join(""),
  };
}

const collators = new Map<string, Intl.Collator>();

export function compareText(a: string, b: string): number {
  const locale = getLocale();
  let collator = collators.get(locale);

  if (!collator) {
    collator = new Intl.Collator(locale);
    collators.set(locale, collator);
  }

  return collator.compare(a, b);
}
