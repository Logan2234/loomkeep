import { isUiV2 } from "#lib/shell/ui-version.js";
import { cubicIn, cubicOut } from "svelte/easing";
import { fade, fly, scale, type TransitionConfig } from "svelte/transition";
import { prefersReducedMotion } from "./motion.js";

// How things come and go, the V1's way or the V2's.

/** Past its place by a few pixels, then back. */
const landing = (t: number) => {
  const overshoot = 1.15;
  const back = t - 1;
  return back * back * ((overshoot + 1) * back + overshoot) + 1;
};

const STEP_MS = 35;
const MAX_STEPS = 12;
let batch = 0;

/** Works that arrive together come up one after the other, quickly. */
export function arrive(node: Element): TransitionConfig {
  if (prefersReducedMotion()) return { duration: 0 };
  if (!isUiV2()) return fade(node, { duration: 150 });
  // The page itself is already sliding in.
  if (document.documentElement.dataset.pageTransition) return { duration: 0 };

  if (batch === 0) requestAnimationFrame(() => (batch = 0));
  const delay = Math.min(batch++, MAX_STEPS) * STEP_MS;
  return fly(node, { y: 14, duration: 280, delay, easing: cubicOut });
}

export function windowIn(node: Element): TransitionConfig {
  if (prefersReducedMotion()) return { duration: 0 };
  if (!isUiV2()) return scale(node, { duration: 180, start: 0.9 });
  return {
    duration: 280,
    css: (t) =>
      `opacity: ${Math.min(1, t * 2)}; transform: translateY(${(1 - landing(t)) * 34}px) scale(${0.96 + 0.04 * cubicOut(t)});`,
  };
}

/** Quicker to leave than to come. */
export function windowOut(node: Element): TransitionConfig {
  if (prefersReducedMotion()) return { duration: 0 };
  if (!isUiV2()) return scale(node, { duration: 180, start: 0.9 });
  return {
    duration: 140,
    easing: cubicIn,
    css: (t, u) =>
      `opacity: ${t}; transform: translateY(${u * 24}px) scale(${1 - 0.03 * u});`,
  };
}

export function toastIn(node: Element): TransitionConfig {
  if (prefersReducedMotion()) return { duration: 0 };
  if (!isUiV2()) return fly(node, { y: 12, duration: 150 });
  return {
    duration: 300,
    css: (t) =>
      `opacity: ${Math.min(1, t * 2)}; transform: translateY(${(1 - landing(t)) * 40}px) scale(${0.94 + 0.06 * cubicOut(t)});`,
  };
}

export function toastOut(node: Element): TransitionConfig {
  if (prefersReducedMotion()) return { duration: 0 };
  if (!isUiV2()) return fade(node, { duration: 120 });
  return fly(node, { y: 20, duration: 160, easing: cubicIn });
}

/** A strip that is dismissed: it goes sideways and the page closes up on it. */
export function foldAway(node: HTMLElement): TransitionConfig {
  if (prefersReducedMotion() || !isUiV2()) return { duration: 0 };
  const height = node.offsetHeight;
  return {
    duration: 240,
    easing: cubicOut,
    css: (t, u) =>
      `overflow: hidden; height: ${t * height}px; opacity: ${Math.max(0, 1 - u * 1.6)}; transform: translateX(${u * 26}px);`,
  };
}

/** A message that has just been sent, or received: it comes from its field. */
export function bubble(
  node: Element,
  { fresh, mine }: { fresh: boolean; mine: boolean },
): TransitionConfig {
  if (!fresh || !isUiV2() || prefersReducedMotion()) return { duration: 0 };
  return {
    duration: 280,
    css: (t) =>
      `opacity: ${Math.min(1, t * 2)}; transform-origin: ${mine ? "100%" : "0"} 100%; transform: translateY(${(1 - landing(t)) * 30}px) scale(${0.86 + 0.14 * landing(t)});`,
  };
}
