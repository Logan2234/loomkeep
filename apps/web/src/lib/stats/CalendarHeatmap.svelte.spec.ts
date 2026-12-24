import { render } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import CalendarHeatmap from "./CalendarHeatmap.svelte";

const zone = process.env.TZ;

beforeEach(() => {
  process.env.TZ = "America/New_York";
});

afterEach(() => {
  process.env.TZ = zone;
});

// Read as an instant, the day's midnight UTC is still the day before there.
it("names each day as it was counted, west of Greenwich too", () => {
  const { container } = render(CalendarHeatmap, {
    props: { days: [{ date: "2026-01-15", count: 3 }] },
  });

  expect(container.querySelector("[title]")?.getAttribute("title")).toMatch(
    /15.*— 3$/,
  );
});
