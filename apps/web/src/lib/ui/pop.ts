import { prefersReducedMotion } from "./motion.js";

// What moves by itself when its value changes, never when it first shows.

const POP: Keyframe[] = [
  { scale: 0.5 },
  { scale: 1.3, offset: 0.45 },
  { scale: 1 },
];
const RING: Keyframe[] = [
  { rotate: "0deg" },
  { rotate: "17deg", offset: 0.2 },
  { rotate: "-13deg", offset: 0.45 },
  { rotate: "7deg", offset: 0.7 },
  { rotate: "0deg" },
];

function play(node: HTMLElement, frames: Keyframe[], duration: number) {
  if (prefersReducedMotion()) return;
  node.animate?.(frames, { duration, easing: "ease-out" });
}

/** Pops when `on` turns true: a favorite, a reaction, the tab one lands on. */
export function popWhen(node: HTMLElement, on: boolean) {
  let was = on;
  return {
    update(next: boolean) {
      if (next && !was) play(node, POP, 380);
      was = next;
    },
  };
}

/** Pops when a count grows: something came in. */
export function popOnRise(node: HTMLElement, count: number) {
  let was = count;
  return {
    update(next: number) {
      if (next > was) play(node, POP, 360);
      was = next;
    },
  };
}

/** Leans `by` pixels sideways for a moment when a count grows. */
export function leanOnRise(
  node: HTMLElement,
  lean: { count: number; by: number },
) {
  let was = lean.count;
  return {
    update(next: typeof lean) {
      if (next.count > was) {
        const out = `translateX(${next.by}px)`;
        play(
          node,
          [
            { transform: "none" },
            { transform: out, offset: 0.25 },
            { transform: out, offset: 0.75 },
            { transform: "none" },
          ],
          900,
        );
      }

      was = next.count;
    },
  };
}

/** Swings like a bell when `on` turns true, or when a count grows. */
export function ringWhen(node: HTMLElement, on: boolean | number) {
  node.style.transformOrigin = "50% 10%";
  let was = Number(on);
  return {
    update(next: boolean | number) {
      if (Number(next) > was) play(node, RING, 560);
      was = Number(next);
    },
  };
}
