import { describe, expect, it } from "vitest";
import { FORGOTTEN_AFTER_DAYS } from "../contracts/library";
import {
  canPause,
  isDormant,
  isForgotten,
  isSetAside,
  resumesPaused,
} from "./staleness";

describe("isForgotten", () => {
  const now = new Date("2026-10-03T12:00:00.000Z");
  const watchedDaysAgo = (days: number) => ({
    status: "WATCHING" as const,
    lastWatchedAt: new Date(now.getTime() - days * 86_400_000).toISOString(),
  });

  it("forgets a show left alone for six months, still dormant", () => {
    const entry = watchedDaysAgo(FORGOTTEN_AFTER_DAYS);

    expect(isForgotten(entry, now)).toBe(true);
    expect(isDormant(entry, now)).toBe(true);
  });

  it("leaves a show paused for a few months a plain dormant one", () => {
    const entry = watchedDaysAgo(FORGOTTEN_AFTER_DAYS - 1);

    expect(isForgotten(entry, now)).toBe(false);
    expect(isDormant(entry, now)).toBe(true);
  });

  it("never forgets a show that isn't in progress or was never watched", () => {
    const old = watchedDaysAgo(400);

    expect(isForgotten({ ...old, status: "COMPLETED" }, now)).toBe(false);
    expect(isForgotten({ status: "WATCHING", lastWatchedAt: null }, now)).toBe(
      false,
    );
  });
});

describe("isSetAside", () => {
  const now = new Date("2026-09-27T12:00:00.000Z");

  it("classifies active works from their latest dated session", () => {
    expect(
      isSetAside(
        {
          status: "PLAYING",
          lastSessionAt: "2026-08-20T12:00:00.000Z",
        },
        "PLAYING",
        now,
      ),
    ).toBe(true);
    expect(
      isSetAside(
        {
          status: "PLAYING",
          lastSessionAt: "2026-09-20T12:00:00.000Z",
        },
        "PLAYING",
        now,
      ),
    ).toBe(false);
  });

  it("leaves out works without a session or outside the active status", () => {
    expect(
      isSetAside({ status: "PLAYING", lastSessionAt: null }, "PLAYING", now),
    ).toBe(false);
    expect(
      isSetAside(
        {
          status: "COMPLETED",
          lastSessionAt: "2026-01-01T12:00:00.000Z",
        },
        "PLAYING",
        now,
      ),
    ).toBe(false);
  });
});

describe("canPause", () => {
  it("is for what has an end, not reached yet", () => {
    const pausable = ["BACKLOG", "TO_READ", "PLAYING", "READING", "DROPPED"];
    for (const status of pausable as Parameters<typeof canPause>[0][])
      expect(canPause(status)).toBe(true);
    for (const status of ["ONGOING", "COMPLETED", "READ"] as const)
      expect(canPause(status)).toBe(false);
  });
});

describe("resumesPaused", () => {
  const now = new Date("2026-10-03T12:00:00.000Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

  it("takes a recent session, newer than the others", () => {
    expect(resumesPaused(daysAgo(0), daysAgo(50), now)).toBe(true);
    expect(resumesPaused(daysAgo(5), null, now)).toBe(true);
  });

  it("ignores one that only completes the history", () => {
    expect(resumesPaused(daysAgo(20), daysAgo(10), now)).toBe(false);
    expect(resumesPaused(daysAgo(45), daysAgo(50), now)).toBe(false);
    expect(resumesPaused(daysAgo(45), null, now)).toBe(false);
  });
});
