import { createHash } from "node:crypto";

export const NOW = new Date();

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128";

const DAY_MS = 24 * 60 * 60 * 1000;

// Activity is dated relative to the day of the seed: streaks, feeds and
// "recent" widgets would otherwise be empty a few weeks later.
export function daysAgo(days: number, hour = 20, minute = 0): Date {
  const date = new Date(NOW.getTime() - days * DAY_MS);
  date.setUTCHours(hour, minute, 0, 0);
  return date > NOW ? new Date(NOW) : date;
}

export function daysFromNow(days: number): Date {
  return new Date(NOW.getTime() + days * DAY_MS);
}

export function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// Deterministic, so two seeds of the same day hold the same data.
let state = 42;

export function randomInt(min: number, max: number): number {
  state = (state * 48271) % 2147483647;
  return min + (state % (max - min + 1));
}
