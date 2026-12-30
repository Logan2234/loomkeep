import { afterEach, expect, it, vi } from "vitest";
import { layout } from "./layout.svelte.js";

function screenOf(...matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.some((part) => query.includes(part)),
    addEventListener: () => {},
  }));
  layout.init();
}

afterEach(() => {
  vi.unstubAllGlobals();
  layout.menuOpen = false;
});

it("leaves a page one column on a phone, or beside an open menu on a tablet", () => {
  screenOf("max-width: 767px");
  expect(layout.oneColumn).toBe(true);

  screenOf("width < 59rem");
  expect(layout.oneColumn).toBe(false);
  layout.menuOpen = true;
  expect(layout.oneColumn).toBe(true);
});

it("keeps two columns on a computer, menu open", () => {
  screenOf();
  layout.menuOpen = true;
  expect(layout.oneColumn).toBe(false);
});
