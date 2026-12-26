import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CountUp from "./CountUp.svelte";

vi.mock("#lib/ui/motion.js", () => ({ prefersReducedMotion: () => false }));

let show: () => void = () => {};

let pending: FrameRequestCallback[] = [];

beforeEach(() => {
  applyUiVersion(true);
  pending = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: object[]) => void) {
        show = () => callback([{ isIntersecting: true }]);
      }

      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) =>
    pending.push(frame),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  applyUiVersion(false);
});

/** What is seen partway, the value itself being there for screen readers. */
async function partway(text: string) {
  const { container } = render(CountUp, { text });
  await tick();
  show();
  await tick();
  pending.shift()?.(performance.now() + 200);
  await tick();
  return container.querySelector("[aria-hidden]")?.textContent?.trim();
}

describe("CountUp", () => {
  it("keeps the shape of the figure while it counts", async () => {
    expect(await partway("3 d 4 h")).toMatch(/^\d d \d h$/);
  });

  it("keeps decimals and thousands apart", async () => {
    expect(await partway("8.4")).toMatch(/^\d\.\d$/);
    expect(await partway("1,248")).toMatch(/^(\d{1,3}|1,\d{3})$/);
  });

  it("leaves a date or a time alone", async () => {
    expect(await partway("12/04/2026")).toBeUndefined();
  });
});
