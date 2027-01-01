import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { idleLabel, pausableChoices, pauseHint } from "./pausing";

const NOW = new Date("2027-01-01T12:00:00Z");
const since = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("idleLabel", () => {
  const played = (
    days: number | null,
    status: "PLAYING" | "ONGOING" | "PAUSED",
  ) =>
    idleLabel(
      "GAMES",
      { status, lastSessionAt: days === null ? null : since(days) },
      NOW,
    );

  it("starts past 30 days, in weeks then in months", () => {
    expect(played(30, "PLAYING")).toBeNull();
    expect(played(36, "PLAYING")).toBe(m.library_idle_play_weeks({ count: 5 }));
    expect(played(75, "PLAYING")).toBe(
      m.library_idle_play_months({ count: 2 }),
    );
    expect(
      idleLabel("BOOKS", { status: "READING", lastSessionAt: since(36) }, NOW),
    ).toBe(m.library_idle_read_weeks({ count: 5 }));
  });

  it("says nothing of a game without an end, paused or never logged", () => {
    expect(played(400, "ONGOING")).toBeNull();
    expect(played(400, "PAUSED")).toBeNull();
    expect(played(null, "PLAYING")).toBeNull();
  });
});

describe("pausing from a library", () => {
  const options = (["PLAYING", "ONGOING", "PAUSED", "COMPLETED"] as const).map(
    (value) => ({ value, label: value }),
  );
  const offered = (current: (typeof options)[number]["value"]) =>
    pausableChoices(options, current).some(({ value }) => value === "PAUSED");

  it("offers it only to what has an end, not reached yet", () => {
    expect(offered("PLAYING")).toBe(true);
    expect(offered("PAUSED")).toBe(true);
    expect(offered("ONGOING")).toBe(false);
    expect(offered("COMPLETED")).toBe(false);
  });

  it("says how much of a selection it would touch", () => {
    expect(pauseHint({ eligible: 2, count: 5 })).toBe(
      m.library_bulk_eligible({ eligible: 2, count: 5 }),
    );
    expect(pauseHint({ eligible: 1, count: 5 })).toBe(
      m.library_bulk_eligible_one({ count: 5 }),
    );
    expect(pauseHint({ eligible: 0, count: 5 })).toBe(
      m.library_bulk_pause_only(),
    );
    expect(pauseHint(null)).toBe(m.library_bulk_pause_only());
  });
});
