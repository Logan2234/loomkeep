import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import { afterEach, expect, it } from "vitest";
import YearHeatmap from "./YearHeatmap.svelte";

// 2026-01-01 is a Thursday.
const days = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  count: i === 316 ? 11 : 1,
}));

afterEach(() => {
  layout.compact = true;
});

it("shows the year from Monday to Sunday, and its best day", () => {
  layout.compact = false;
  render(YearHeatmap, { days });

  const weeks = [...screen.getByRole("img").children];
  expect(weeks).toHaveLength(53);
  const filled = [...weeks[0].children].map(
    (cell) => (cell as HTMLElement).dataset.date !== undefined,
  );
  expect(filled.slice(0, 7)).toEqual([
    false,
    false,
    false,
    true,
    true,
    true,
    true,
  ]);
  expect(
    screen.getByText(
      m.stats_video_record_day({ count: "11", date: "Friday, November 13" }),
    ),
  ).toBeTruthy();
});

it("keeps to half the year on a phone", () => {
  layout.compact = true;
  render(YearHeatmap, { days });
  expect(screen.getByRole("img").children).toHaveLength(26);
});
