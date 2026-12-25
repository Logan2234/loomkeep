import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSearchFilter } from "./panel-search.svelte";

describe("createSearchFilter", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for a pause, and drops the search at once when the field empties", () => {
    let text = $state("");
    let filter!: ReturnType<typeof createSearchFilter>;
    const destroy = $effect.root(() => {
      filter = createSearchFilter(() => text);
    });

    text = "du";
    flushSync();
    vi.advanceTimersByTime(200);
    text = " dune ";
    flushSync();
    vi.advanceTimersByTime(200);
    expect(filter.value).toBe("");
    vi.advanceTimersByTime(100);
    expect(filter.value).toBe("dune");

    text = "dune m";
    flushSync();
    text = "";
    flushSync();
    expect(filter.value).toBe("");
    vi.advanceTimersByTime(1000);
    expect(filter.value).toBe("");
    destroy();
  });
});
