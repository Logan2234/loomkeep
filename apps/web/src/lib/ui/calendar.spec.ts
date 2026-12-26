import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addMonths,
  dateParts,
  dayFrom,
  monthDays,
  readDate,
  typeDate,
} from "./calendar";

const speak = (locale: string) => (auth.user = { locale } as UserDto);

beforeEach(() => speak("fr"));
afterEach(() => (auth.user = null));

describe("typing a date", () => {
  it("puts the slashes in, and a zero before a lone digit", () => {
    expect(typeDate("26")).toBe("26");
    expect(typeDate("261")).toBe("26/1");
    expect(typeDate("26122026")).toBe("26/12/2026");
    expect(typeDate("7/3/1990")).toBe("07/03/1990");
    expect(typeDate("26/12/20267")).toBe("26/12/2026");
  });

  it("follows the order of the reader's language", () => {
    expect(readDate("26/12/2026")).toBe("2026-12-26");
    speak("en");
    expect(dateParts()).toEqual(["month", "day", "year"]);
    expect(readDate("12/26/2026")).toBe("2026-12-26");
    expect(readDate("26/12/2026")).toBeNull();
  });

  it("refuses a day the calendar doesn't have", () => {
    expect(readDate("31/02/2026")).toBeNull();
    expect(readDate("29/02/2024")).toBe("2024-02-29");
    expect(readDate("26/12")).toBeNull();
    expect(dayFrom({ day: "1", month: "1", year: "0026" })).toBeNull();
  });
});

describe("a month", () => {
  it("shows six weeks, from the day the reader's weeks start on", () => {
    expect(monthDays("2026-12-26")).toHaveLength(42);
    expect(monthDays("2026-12-26")[0]).toBe("2026-11-30");
    speak("en");
    expect(monthDays("2026-12-26")[0]).toBe("2026-11-29");
  });

  it("stays in the month one goes to", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-31", -2)).toBe("2025-11-30");
    expect(addMonths("2026-12-05", 1)).toBe("2027-01-05");
  });
});
