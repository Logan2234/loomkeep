import { describe, expect, it } from "vitest";
import { GHOST_AFTER_DAYS } from "../contracts/library";
import { isDormant, isGhost, isSessionPaused } from "./staleness";

describe("isGhost", () => {
  const now = new Date("2026-10-03T12:00:00.000Z");
  const watchedDaysAgo = (days: number) => ({
    status: "WATCHING" as const,
    lastWatchedAt: new Date(now.getTime() - days * 86_400_000).toISOString(),
  });

  it("turns a show left alone for six months into a ghost, still dormant", () => {
    const entry = watchedDaysAgo(GHOST_AFTER_DAYS);

    expect(isGhost(entry, now)).toBe(true);
    expect(isDormant(entry, now)).toBe(true);
  });

  it("leaves a show paused for a few months a plain dormant one", () => {
    const entry = watchedDaysAgo(GHOST_AFTER_DAYS - 1);

    expect(isGhost(entry, now)).toBe(false);
    expect(isDormant(entry, now)).toBe(true);
  });

  it("never haunts a show that isn't in progress or was never watched", () => {
    const old = watchedDaysAgo(400);

    expect(isGhost({ ...old, status: "COMPLETED" }, now)).toBe(false);
    expect(isGhost({ status: "WATCHING", lastWatchedAt: null }, now)).toBe(
      false,
    );
  });
});

describe("isSessionPaused", () => {
  const now = new Date("2026-09-27T12:00:00.000Z");

  it("classifies active works from their latest dated session", () => {
    expect(
      isSessionPaused(
        {
          status: "PLAYING",
          lastSessionAt: "2026-08-20T12:00:00.000Z",
        },
        "PLAYING",
        now,
      ),
    ).toBe(true);
    expect(
      isSessionPaused(
        {
          status: "PLAYING",
          lastSessionAt: "2026-09-20T12:00:00.000Z",
        },
        "PLAYING",
        now,
      ),
    ).toBe(false);
  });

  it("does not pause works without a session or outside the active status", () => {
    expect(
      isSessionPaused(
        { status: "PLAYING", lastSessionAt: null },
        "PLAYING",
        now,
      ),
    ).toBe(false);
    expect(
      isSessionPaused(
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
