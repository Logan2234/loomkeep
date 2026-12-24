import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import PosterSnow from "./PosterSnow.svelte";

vi.mock("#lib/ui/motion.js", () => ({ prefersReducedMotion: () => false }));

afterEach(() => vi.useRealTimers());

async function point(poster: HTMLElement, type: string, pointerType: string) {
  poster.dispatchEvent(new PointerEvent(type, { pointerType }));
  await tick();
}

it("falls once under the mouse, and never climbs back", async () => {
  vi.useFakeTimers();
  render(PosterSnow);
  const snow = screen.getByTestId("poster-snow");
  const poster = snow.parentElement!;
  expect(snow.dataset.state).toBe("lying");

  await point(poster, "pointerenter", "touch");
  expect(snow.dataset.state).toBe("lying");

  await point(poster, "pointerenter", "mouse");
  expect(snow.dataset.state).toBe("falling");

  await point(poster, "pointerleave", "mouse");
  await vi.advanceTimersByTimeAsync(2000);
  expect(snow.dataset.state).toBe("gone");

  await point(poster, "pointerenter", "mouse");
  expect(snow.dataset.state).toBe("gone");
});
