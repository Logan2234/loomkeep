import { describe, expect, it } from "vitest";
import { daySection, groupByDay } from "./day-sections";

describe("groupByDay", () => {
  const now = new Date("2026-10-14T20:00:00");

  it("sorts entries by the reader's local day", () => {
    expect(daySection("2026-10-14T00:30:00", now)).toBe("today");
    expect(daySection("2026-10-13T23:59:00", now)).toBe("yesterday");
    expect(daySection("2026-10-08T12:00:00", now)).toBe("week");
    expect(daySection("2026-10-01T12:00:00", now)).toBe("older");
  });

  it("groups consecutive entries under one heading each", () => {
    const groups = groupByDay(
      [
        { id: "a", createdAt: "2026-10-14T19:00:00" },
        { id: "b", createdAt: "2026-10-14T08:00:00" },
        { id: "c", createdAt: "2026-10-13T08:00:00" },
        { id: "d", createdAt: "2026-09-01T08:00:00" },
      ],
      now,
    );

    expect(groups.map((g) => [g.section, g.entries.map((e) => e.id)])).toEqual([
      ["today", ["a", "b"]],
      ["yesterday", ["c"]],
      ["older", ["d"]],
    ]);
  });
});
