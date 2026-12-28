import { prefersReducedMotion } from "./motion.js";

function offsetWithin(
  el: HTMLElement,
  container: HTMLElement,
): { left: number; top: number } {
  let left = 0;
  let top = 0;
  let at: Element | null = el;

  while (at instanceof HTMLElement && at !== container) {
    left += at.offsetLeft;
    top += at.offsetTop;
    at = at.offsetParent;
  }

  return { left, top };
}

/**
 * Where to draw the one mark that slides to the chosen item, rather than one
 * mark per item. The container must be positioned. Null until measured.
 */
export function createSlidingMark(
  container: () => HTMLElement | null | undefined,
  chosen: () => HTMLElement | null | undefined,
) {
  let place = $state<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  // Off until the first placement has painted, so the mark doesn't sweep in
  // from the left edge when the page loads.
  let animate = $state(false);

  function measure() {
    const box = container();
    const el = chosen();
    place =
      box && el && el.offsetWidth > 0
        ? {
            ...offsetWithin(el, box),
            width: el.offsetWidth,
            height: el.offsetHeight,
          }
        : null;
  }

  $effect(measure);

  $effect(() => {
    if (!place || animate || prefersReducedMotion()) return;
    const frame = requestAnimationFrame(() => (animate = true));
    return () => cancelAnimationFrame(frame);
  });

  // Widths change once web fonts load and when labels change language.
  $effect(() => {
    const box = container();
    const el = chosen();
    if (!box || !el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(el);
    return () => observer.disconnect();
  });

  return {
    get place() {
      return place;
    },
    get animate() {
      return animate;
    },
  };
}
