import { layout } from "#lib/shell/layout.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { beforeEach, expect, it, vi } from "vitest";
import QuickLinksWidget from "./QuickLinksWidget.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const widget = {
  id: "w1",
  type: "quickLinks" as const,
  x: 0,
  y: 0,
  w: 12,
  h: 3,
};
const size = { width: 674, height: 150 };

beforeEach(() => {
  layout.compact = false;
});

const columns = () =>
  screen.getByRole("list").style.gridTemplateColumns.match(/\d+/)![0];

it("gives each link more room where the page stacks its blocks", () => {
  renderWithQuery(QuickLinksWidget, { widget, size, stacked: true });

  expect(columns()).toBe("4");
});

it("keeps its tiles tight on the grid", () => {
  renderWithQuery(QuickLinksWidget, { widget, size });

  expect(columns()).toBe("5");
});
