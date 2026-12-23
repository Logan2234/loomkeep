import { formatRuntime } from "#lib/ui/format.js";
import { describe, expect, it } from "vitest";
import type { SessionLike } from "../session-domain";
import { sessionWeek } from "./week";

const session = (day: number, pagesRead: number) => ({
  id: `${day}-${pagesRead}`,
  durationMinutes: 0,
  notes: null,
  occurredAt: new Date(2026, 11, day, 12).toISOString(),
  pagesRead,
});
const day = (date: string, durationMinutes = 0) => ({
  date,
  durationMinutes,
  sessionCount: 0,
});
const pages = {
  of: (s: SessionLike) => (s as unknown as { pagesRead: number }).pagesRead,
  label: (count: number) => `${count} pages`,
};
const summary = {
  items: [session(23, 24), session(23, 6), session(10, 50)],
  hasMore: false,
  totalSessions: 3,
  totalTrackedMinutes: 90,
  weekMinutes: 90,
  weekSessions: 2,
  weekDays: [day("2026-12-22", 0), day("2026-12-23", 90)],
};

describe("sessionWeek", () => {
  it("adds up the pages of the week, timed or not", () => {
    expect(sessionWeek(summary, pages)).toEqual({
      days: [
        { date: "2026-12-22", value: 0, label: "0 pages" },
        { date: "2026-12-23", value: 30, label: "30 pages" },
      ],
      total: "30 pages",
    });
  });

  it("falls back to the time when some sessions are on another page", () => {
    expect(sessionWeek({ ...summary, weekSessions: 9 }, pages)).toMatchObject({
      total: formatRuntime(90),
      days: [{ value: 0 }, { value: 90 }],
    });
  });

  it("counts a game in time", () => {
    expect(sessionWeek(summary, undefined).total).toBe(formatRuntime(90));
  });
});
