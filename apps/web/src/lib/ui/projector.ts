import { prefersReducedMotion } from "./motion.js";

/**
 * Attachment: carries the V2's projector over a poster wall, as `--beam-x` and
 * `--beam-y` on the element for its scrim to read. Left unset, the scrim's own
 * defaults keep the beam still: only a mouse carries it, since a finger
 * scrolls the page, and never under reduced motion.
 */
export function projector(wall: HTMLElement) {
  const aim = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || prefersReducedMotion()) return;
    const rect = wall.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    wall.style.setProperty("--beam-x", `${x}%`);
    wall.style.setProperty("--beam-y", `${y}%`);
  };

  wall.addEventListener("pointermove", aim);
  return () => wall.removeEventListener("pointermove", aim);
}
