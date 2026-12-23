import { prefersReducedMotion } from "#lib/ui/motion.js";
import { tick } from "svelte";
import { fly } from "svelte/transition";

// The V2's filters open in the page, beside the works. The layout changes at
// once, then what's on screen slides from its old place to the new one:
// animating the width itself would resize the posters, then drop them to
// their new columns in one jump.

const DURATION = 220;
const GLIDE = { duration: DURATION, easing: "cubic-bezier(0.2, 0, 0, 1)" };

let gliding: Animation[] = [];

const onScreen = (rect: DOMRect) => rect.bottom > 0 && rect.top < innerHeight;

/**
 * Runs `toggle`, which opens or closes the panel beside `list`, and glides the
 * list along: poster by poster when it's a grid, whose columns change, else as
 * one block that widens or narrows.
 */
export async function glideBeside(
  list: HTMLElement | undefined,
  grid: boolean,
  toggle: () => void,
): Promise<void> {
  if (!list || prefersReducedMotion()) {
    toggle();
    return;
  }

  const posters = grid
    ? [...list.querySelectorAll<HTMLElement>("[data-library-item]")]
    : [];
  // Read before cancelling: a second click picks up from mid-glide.
  const width = list.offsetWidth;
  const before = posters.map((poster) => poster.getBoundingClientRect());
  for (const animation of gliding) animation.cancel();

  toggle();
  await tick();

  if (!grid) {
    const marginRight = `${list.offsetWidth - width}px`;
    gliding = [list.animate([{ marginRight }, { marginRight: "0px" }], GLIDE)];
    return;
  }

  const after = posters.map((poster) => poster.getBoundingClientRect());
  gliding = posters.flatMap((poster, i) => {
    const [from, to] = [before[i], after[i]];
    if (!onScreen(from))
      return onScreen(to)
        ? [poster.animate([{ opacity: 0 }, { opacity: 1 }], GLIDE)]
        : [];
    const transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
    return [
      poster.animate(
        [
          { transform, transformOrigin: "0 0" },
          { transform: "none", transformOrigin: "0 0" },
        ],
        GLIDE,
      ),
    ];
  });
}

const slide = (node: Element) =>
  fly(node, { x: 24, duration: prefersReducedMotion() ? 0 : DURATION });

export function panelIn(node: HTMLElement) {
  node.style.position = "";
  return slide(node);
}

/** Out of the flow first, so the works take its room while it leaves. */
export function panelOut(node: HTMLElement) {
  node.style.position = "absolute";
  return slide(node);
}
