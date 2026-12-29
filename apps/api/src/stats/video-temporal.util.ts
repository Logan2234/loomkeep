import type { StatsWindow } from "@loomkeep/shared/contracts";
import { DAY_MS, utcDateKey } from "../common/date.util";
import { localClock } from "../common/local-day.util";
import type { ActivityDayResponseDto } from "./dto/activity-day-response.dto";
import type { MonthCountResponseDto } from "./dto/social-stats-response.dto";
import type {
  HourCountResponseDto,
  MonthMinutesResponseDto,
  WeekdayCountResponseDto,
  YearMinutesResponseDto,
} from "./dto/video-temporal-response.dto";

/** Cutoff date for a rolling window, or null for "ALL" (no filter). */
export function windowStart(period: StatsWindow, now: Date): Date | null {
  switch (period) {
    case "WEEK":
      return new Date(now.getTime() - 7 * DAY_MS);
    case "MONTH":
      return new Date(now.getTime() - 30 * DAY_MS);
    case "YEAR":
      return new Date(now.getTime() - 365 * DAY_MS);
    case "ALL":
      return null;
  }
}

/** "YYYY-MM" (UTC) — the key both monthly bucketings below group on. */
export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Keys of the last `months` calendar months, ending with `now`'s, oldest first. */
function lastMonthKeys(months: number, now: Date): string[] {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();

  return Array.from({ length: months }, (_, i) =>
    monthKey(new Date(Date.UTC(year, month - (months - 1 - i), 1))),
  );
}

/** Daily counts for the last `days` days ending today, zero-filled. */
export function computeHeatmap(
  dates: Date[],
  days: number,
  now: Date = new Date(),
): ActivityDayResponseDto[] {
  const counts = new Map<string, number>();
  const start = new Date(now.getTime() - (days - 1) * DAY_MS);
  // Compare calendar dates, not exact timestamps — one later in the same
  // day as `now` must still count, regardless of `now`'s own time-of-day.
  const startDate = utcDateKey(start);
  const endDate = utcDateKey(now);

  for (const d of dates) {
    const key = utcDateKey(d);
    if (key < startDate || key > endDate) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const result: ActivityDayResponseDto[] = [];

  for (let i = 0; i < days; i++) {
    const date = utcDateKey(new Date(start.getTime() + i * DAY_MS));
    result.push({ date, count: counts.get(date) ?? 0 });
  }

  return result;
}

/** 7 zero-filled buckets, Sunday=0, in the member's time zone. */
export function computeWeekdayCounts(
  dates: Date[],
  timezone: string,
): WeekdayCountResponseDto[] {
  const clock = localClock(timezone);
  const counts = new Array<number>(7).fill(0);
  for (const d of dates) counts[clock(d).weekday]++;
  return counts.map((count, weekday) => ({ weekday, count }));
}

/** 24 zero-filled buckets, in the member's time zone. */
export function computeHourCounts(
  dates: Date[],
  timezone: string,
): HourCountResponseDto[] {
  const clock = localClock(timezone);
  const counts = new Array<number>(24).fill(0);
  for (const d of dates) counts[clock(d).hour]++;
  return counts.map((count, hour) => ({ hour, count }));
}

export interface DatedMinutes {
  watchedAt: Date;
  minutes: number;
}

/** Last `months` calendar months ending with the current one, zero-filled. */
export function computeMonthlyMinutes(
  rows: DatedMinutes[],
  months: number,
  now: Date = new Date(),
): MonthMinutesResponseDto[] {
  const byMonth = new Map<string, number>();

  for (const r of rows) {
    const key = monthKey(r.watchedAt);
    byMonth.set(key, (byMonth.get(key) ?? 0) + r.minutes);
  }

  return lastMonthKeys(months, now).map((month) => ({
    month,
    minutes: byMonth.get(month) ?? 0,
  }));
}

// Same last-N-months zero-filled bucketing as {@link computeMonthlyMinutes},
// generalised to a plain event count — used by the social temporal panels
// (new followers/month, reviews+comments/month), where there's no "minutes"
// to sum.
export function computeMonthlyCounts(
  dates: Date[],
  months: number,
  now: Date = new Date(),
): MonthCountResponseDto[] {
  const byMonth = new Map<string, number>();

  for (const d of dates) {
    const key = monthKey(d);
    byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
  }

  return lastMonthKeys(months, now).map((month) => ({
    month,
    count: byMonth.get(month) ?? 0,
  }));
}

/** Every calendar year with activity, ascending. */
export function computeYearlyMinutes(
  rows: DatedMinutes[],
): YearMinutesResponseDto[] {
  const byYear = new Map<number, number>();

  for (const r of rows) {
    const year = r.watchedAt.getUTCFullYear();
    byYear.set(year, (byYear.get(year) ?? 0) + r.minutes);
  }

  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, minutes]) => ({ year, minutes }));
}

/** The year with the most minutes, or null when there's no activity. */
export function mostActiveYear(
  yearly: YearMinutesResponseDto[],
): number | null {
  if (yearly.length === 0) return null;
  return yearly.reduce((best, y) => (y.minutes > best.minutes ? y : best)).year;
}

/**
 * Consecutive days, ending today or yesterday, with at least one watch.
 * Today not having a watch yet doesn't break the streak (you might still
 * watch something before the day is over) — but two missed days does.
 */
export function computeStreak(
  watchedAt: Date[],
  now: Date = new Date(),
): number {
  const days = new Set(watchedAt.map(utcDateKey));
  let cursor = new Date(now);
  if (!days.has(utcDateKey(cursor)))
    cursor = new Date(cursor.getTime() - DAY_MS);

  let streak = 0;

  while (days.has(utcDateKey(cursor))) {
    streak++;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  return streak;
}

/**
 * Whether `now`'s calendar day already has a watch counted toward the
 * streak — i.e. nothing more is needed before midnight for it to survive.
 * Kept separate from `computeStreak` itself: its other two callers (the
 * streak achievements, `StatsService`'s contribution count) have no use for
 * this; only the profile's own activity stats do.
 */
export function isStreakSecuredToday(
  watchedAt: Date[],
  now: Date = new Date(),
): boolean {
  const today = utcDateKey(now);
  return watchedAt.some((d) => utcDateKey(d) === today);
}

/** Whether each UTC day of `now`'s week, Monday first, has an activity. */
export function activeWeekDays(
  activityAt: Date[],
  now: Date = new Date(),
): boolean[] {
  const days = new Set(activityAt.map(utcDateKey));
  const sinceMonday = (now.getUTCDay() + 6) % 7;

  return Array.from({ length: 7 }, (_, i) =>
    days.has(utcDateKey(new Date(now.getTime() + (i - sinceMonday) * DAY_MS))),
  );
}
