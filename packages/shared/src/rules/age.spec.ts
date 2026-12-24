import { describe, expect, it } from "vitest";
import { ageInYears, isAdult } from "./age";

describe("isAdult", () => {
  const today = new Date("2026-07-08T12:00:00Z");

  it("is false when the birth date is unknown", () => {
    expect(isAdult(null, today)).toBe(false);
    expect(isAdult("", today)).toBe(false);
  });

  it("turns true on the 18th birthday, not the day before", () => {
    expect(isAdult("2008-07-08", today)).toBe(true);
    expect(isAdult("2008-07-09", today)).toBe(false);
    expect(isAdult("2008-01-01", today)).toBe(true);
    expect(isAdult("2010-01-01", today)).toBe(false);
  });

  it("reads a Date like the same day written out", () => {
    expect(isAdult(new Date("2008-07-08"), today)).toBe(true);
    expect(isAdult(new Date("2008-07-09"), today)).toBe(false);
  });

  it("changes day at midnight UTC", () => {
    expect(isAdult("2008-07-08", new Date("2026-07-07T23:59:59Z"))).toBe(false);
    expect(isAdult("2008-07-08", new Date("2026-07-08T00:00:00Z"))).toBe(true);
  });
});

describe("ageInYears", () => {
  const now = new Date("2026-06-15T00:00:00.000Z");

  it("counts a full year once the birthday has passed this year", () => {
    expect(ageInYears(new Date("2000-06-15T00:00:00.000Z"), now)).toBe(26);
    expect(ageInYears(new Date("2000-01-01T00:00:00.000Z"), now)).toBe(26);
  });

  it("doesn't count this year until the birthday has passed", () => {
    expect(ageInYears(new Date("2000-06-16T00:00:00.000Z"), now)).toBe(25);
    expect(ageInYears(new Date("2000-12-31T00:00:00.000Z"), now)).toBe(25);
  });
});
