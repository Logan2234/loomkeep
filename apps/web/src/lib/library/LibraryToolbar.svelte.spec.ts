import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import LibraryToolbar from "./LibraryToolbar.svelte";

afterEach(() => vi.unstubAllGlobals());

// Its background would cut the light of the first row's covers.
it("has a background only once works scroll under it", async () => {
  let report!: (entry: Partial<IntersectionObserverEntry>) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        report = (entry) =>
          callback(
            [entry as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }

      observe() {}
      disconnect() {}
    },
  );
  render(LibraryToolbar, {
    alwaysShown: [{ value: "PLAYING", label: "Playing" }],
    statuses: [],
    onStatus: vi.fn(),
    filterCount: 0,
    filtersOpen: false,
    onFilters: vi.fn(),
    sorts: [{ value: "added", label: "Added" }],
    sort: "added",
    reversed: false,
  });
  const bar = screen
    .getByRole("group", { name: m.common_status() })
    .closest(".sticky")!;
  const top = (y: number) => ({ top: y }) as DOMRectReadOnly;

  expect(bar.classList).not.toContain("bg-bg");
  expect(bar.classList).not.toContain("stuck");

  report({ isIntersecting: false, boundingClientRect: top(-1) });
  await tick();
  expect(bar.classList).toContain("stuck");

  report({ isIntersecting: true, boundingClientRect: top(0) });
  await tick();
  expect(bar.classList).not.toContain("stuck");

  report({ isIntersecting: false, boundingClientRect: top(2000) });
  await tick();
  expect(bar.classList).not.toContain("stuck");
});
