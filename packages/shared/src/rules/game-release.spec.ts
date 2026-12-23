import { describe, expect, it } from "vitest";
import {
  gameReleaseAlertDay,
  isReleaseUpcoming,
  isVagueGameRelease,
} from "./game-release";

const now = new Date("2026-10-04T12:00:00Z");

describe("game release", () => {
  it("is upcoming until its period begins", () => {
    expect(isReleaseUpcoming("2026-11-19", "DAY", now)).toBe(true);
    expect(isReleaseUpcoming("2026-10-04", "DAY", now)).toBe(false);
    // "October 2026" is out from the 1st, "2026" from January.
    expect(isReleaseUpcoming("2026-10-01", "MONTH", now)).toBe(false);
    expect(isReleaseUpcoming("2026-01-01", "YEAR", now)).toBe(false);
    expect(isReleaseUpcoming("2027-01-01", "YEAR", now)).toBe(true);
  });

  it("is upcoming when announced without a date, not when the date is unknown", () => {
    expect(isReleaseUpcoming(null, "TBD", now)).toBe(true);
    expect(isReleaseUpcoming(null, null, now)).toBe(false);
  });

  it("alerts on the day, or on a month's 1st, never on a vaguer date", () => {
    expect(gameReleaseAlertDay("2026-11-19", "DAY")).toBe("2026-11-19");
    expect(gameReleaseAlertDay("2027-03-01", "MONTH")).toBe("2027-03-01");
    expect(gameReleaseAlertDay("2027-10-01", "QUARTER")).toBeNull();
    expect(gameReleaseAlertDay("2028-01-01", "YEAR")).toBeNull();
    expect(gameReleaseAlertDay(null, "TBD")).toBeNull();
  });

  it("calls vague every date a reminder waits on, unknown precision included", () => {
    expect(isVagueGameRelease("DAY")).toBe(false);
    expect(isVagueGameRelease("MONTH")).toBe(false);
    expect(isVagueGameRelease("QUARTER")).toBe(true);
    expect(isVagueGameRelease(null)).toBe(true);
    expect(gameReleaseAlertDay("2026-11-19", null)).toBeNull();
  });
});
