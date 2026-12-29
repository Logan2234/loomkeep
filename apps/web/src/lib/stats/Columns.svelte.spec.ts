import { layout } from "#lib/shell/layout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import Columns from "./Columns.svelte";

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  label: `M${i + 1}`,
  value: i,
}));

describe("Columns", () => {
  const compact = layout.compact;
  afterEach(() => (layout.compact = compact));

  it("names every other month on a phone", () => {
    layout.compact = true;
    render(Columns, { points: MONTHS, label: "Hours" });
    expect(screen.getByText("M1")).toBeTruthy();
    expect(screen.queryByText("M2")).toBeNull();
    expect(screen.getByText("M11")).toBeTruthy();
  });

  it("names every month on a wide screen", () => {
    layout.compact = false;
    render(Columns, { points: MONTHS, label: "Hours" });

    for (const { label } of MONTHS) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });
});
