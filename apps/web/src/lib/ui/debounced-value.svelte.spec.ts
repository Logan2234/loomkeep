import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { debouncedValue } from "./debounced-value.svelte";

describe("debouncedValue", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("follows the value once it settles, and stops with its owner", () => {
    let typed = $state("");
    let searched!: ReturnType<typeof debouncedValue<string>>;
    const destroy = $effect.root(() => {
      searched = debouncedValue(() => typed.trim(), 250, "");
    });

    for (const text of ["d", "du", "dune "]) {
      typed = text;
      flushSync();
      vi.advanceTimersByTime(200);
    }

    expect(searched.current).toBe("");
    vi.advanceTimersByTime(50);
    expect(searched.current).toBe("dune");

    typed = "dune messiah";
    flushSync();
    destroy();
    vi.runAllTimers();
    expect(searched.current).toBe("dune");
  });
});
