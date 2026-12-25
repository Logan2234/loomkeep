import { afterEach, describe, expect, it, vi } from "vitest";
import { auth } from "../auth/auth.svelte";
import { getLocale, overwriteGetLocale } from "../paraglide/runtime.js";
import {
  cappedCount,
  compareText,
  formatAge,
  formatBytes,
  formatDate,
  formatDurationMs,
  formatHours,
  formatLanguage,
  formatMonth,
  formatPercent,
  formatRelative,
  formatRuntime,
  formatRuntimeTimecode,
  joinMeta,
  percentParts,
  presentParts,
} from "./format";

vi.mock("../auth/auth.svelte", () => ({ auth: { user: { locale: "en" } } }));
const originalGetLocale = getLocale;
const originalUser = auth.user;

describe("formatMonth", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    process.env.TZ = zone;
  });

  // A month's first midnight UTC is still the month before in New York.
  it("names the month whatever the reader's time zone", () => {
    process.env.TZ = "America/New_York";

    expect(formatMonth("2026-01", "en")).toBe("Jan");
    expect(formatMonth("2026-12", "en")).toBe("Dec");
  });
});

describe("localized presentation helpers", () => {
  it("formats percentages and keeps separate KPI units", () => {
    expect(formatPercent(12.3, {}, "en-US")).toBe("12.3%");
    expect(formatPercent(12.3, {}, "fr-FR").replace(/\s/g, " ")).toBe("12,3 %");
    expect(percentParts(12.3, "de-DE")).toEqual({ value: "12,3", unit: "%" });
  });

  it("caches language names separately for each display locale", () => {
    expect(formatLanguage("fr", "en-US")).toBe("French");
    expect(formatLanguage("fr", "fr-FR")).toBe("français");
  });

  it("shows a calendar day as that day, whatever the viewer's time zone", () => {
    const day = { day: "numeric", month: "long", year: "numeric" } as const;
    // An instant at midnight UTC is still the previous evening in New York…
    expect(
      formatDate(
        "2026-11-25T00:00:00.000Z",
        { ...day, timeZone: "America/New_York" },
        "en-US",
      ),
    ).toBe("November 24, 2026");
    // …but a bare release date is a day, not an instant.
    expect(formatDate("2026-11-25", day, "en-US")).toBe("November 25, 2026");
  });

  it("keeps zero-valued metadata while omitting missing parts", () => {
    expect(presentParts("", null, 0, "2026", undefined)).toEqual(["0", "2026"]);
  });
});
afterEach(() => {
  auth.user = originalUser;
  overwriteGetLocale(originalGetLocale);
  vi.useRealTimers();
});

describe("joinMeta", () => {
  it("joins the known parts with a middle dot and skips the missing ones", () => {
    expect(joinMeta("Film", 2024)).toBe("Film · 2024");
    expect(joinMeta("", null, 2024, undefined)).toBe("2024");
    expect(joinMeta(null)).toBe("");
  });
});

describe("formatRuntimeTimecode", () => {
  it("reads as mm:00 under an hour and h:mm:00 from an hour up", () => {
    expect(formatRuntimeTimecode(48)).toBe("48:00");
    expect(formatRuntimeTimecode(7)).toBe("07:00");
    expect(formatRuntimeTimecode(60)).toBe("1:00:00");
    expect(formatRuntimeTimecode(166)).toBe("2:46:00");
  });
});

describe("formatRuntime", () => {
  it("reads as people say it", () => {
    auth.user!.locale = "fr";
    overwriteGetLocale(() => "fr");
    expect(formatRuntime(45)).toBe("45 min");
    expect(formatRuntime(120)).toBe("2 h");
    expect(formatRuntime(125)).toBe("2 h 05");
    expect(formatRuntime(169)).toBe("2 h 49");
  });
});

describe("formatHours", () => {
  it("rounds to minutes, half-hours under 10 h, then whole hours", () => {
    auth.user!.locale = "fr";
    overwriteGetLocale(() => "fr");
    expect(formatHours(45)).toBe("45 min");
    expect(formatHours(150)).toBe("2,5 h");
    expect(formatHours(2460)).toBe("41 h");
    expect(formatHours(74_400)).toBe("1 240 h");
  });
});

describe("localized formatting", () => {
  it("formats duration decimals in the requested language", () => {
    expect(formatDurationMs(1500, "fr-FR")).toBe("1,5 s");
    expect(formatDurationMs(1500, "en-US")).toBe("1.5 s");
    expect(formatDurationMs(500, "fr-FR")).toBe("500 ms");
    expect(formatDurationMs(1000, "en-US")).toBe("1.0 s");
    expect(formatDurationMs(120_000, "fr-FR")).toBe("2 min");
    expect(formatDurationMs(125_400, "fr-FR")).toBe("2 min 5 s");
  });
  it("formats byte units and decimals in English", () => {
    auth.user!.locale = "en";
    overwriteGetLocale(() => "en");
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 ** 2)).toBe("1.0 MB");
    expect(formatBytes(1024 ** 3)).toBe("1.0 GB");
  });

  it("preserves French byte units and decimals", () => {
    auth.user!.locale = "fr";
    overwriteGetLocale(() => "fr");
    expect(formatBytes(512)).toBe("512 o");
    expect(formatBytes(1536)).toBe("1,5 Ko");
    expect(formatBytes(1024 ** 2)).toBe("1,0 Mo");
    expect(formatBytes(1024 ** 3)).toBe("1,0 Go");
  });

  it("respects an explicit locale even for a date less than a minute ago", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-30T12:00:00Z"));
    overwriteGetLocale(() => "fr");
    expect(formatRelative("2026-08-30T11:59:50Z", "en-US")).toBe("Just now");
  });

  it("uses the active locale before the account has loaded", () => {
    auth.user = null;
    overwriteGetLocale(() => "en");
    expect(formatBytes(1536)).toBe("1.5 KB");
  });
});

describe("formatAge", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ["en", ["Just now", "12m", "3h", "4d", "Aug 1"]],
    ["fr", ["À l'instant", "12 min", "3 h", "4 j", "1 août"]],
  ] as const)(
    "says how long ago in the fewest letters (%s)",
    (locale, ages) => {
      auth.user = null;
      overwriteGetLocale(() => locale);
      vi.useFakeTimers({ now: new Date("2026-08-30T12:00:00Z") });

      const dates = [
        "2026-08-30T11:59:30Z",
        "2026-08-30T11:47:30Z",
        "2026-08-30T08:30:00Z",
        "2026-08-26T10:00:00Z",
        "2026-08-01T12:00:00Z",
      ];
      const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
      expect(dates.map((date) => plain(formatAge(date)))).toEqual(ages);
    },
  );
});

describe("localized text comparison", () => {
  it("sorts accented labels using the active UI language", () => {
    overwriteGetLocale(() => "fr");
    expect(["zèbre", "éclair", "abricot"].sort(compareText)).toEqual([
      "abricot",
      "éclair",
      "zèbre",
    ]);
    overwriteGetLocale(() => "it");
    expect(Math.sign(compareText("éclair", "zèbre"))).toBe(
      Math.sign(new Intl.Collator("it").compare("éclair", "zèbre")),
    );
  });
});

describe("cappedCount", () => {
  it("cuts a count only past its cap", () => {
    expect(cappedCount(9, 9)).toBe("9");
    expect(cappedCount(10, 9)).toBe("9+");
    expect(cappedCount(100, 99)).toBe("99+");
  });
});
