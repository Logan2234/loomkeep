const WITHIN_MS = 300;
const TOLERANCE = 24;
const OWN_TAP = "a, button, input, label, [role='button']";

type DoubleTapParams = {
  onDoubleTap: () => void;
  enabled?: boolean;
};

/**
 * Two quick taps of a finger on the node. Taps on a link or a button inside it
 * stay theirs.
 */
export function doubletap(node: HTMLElement, params: DoubleTapParams) {
  let { onDoubleTap, enabled = true } = params;
  let press: { x: number; y: number; at: number } | null = null;
  let last: { x: number; y: number; at: number } | null = null;

  const near = (
    a: { x: number; y: number },
    b: { x: number; y: number },
  ): boolean => Math.hypot(a.x - b.x, a.y - b.y) <= TOLERANCE;

  function down(event: PointerEvent) {
    press = null;
    if (!enabled || event.pointerType !== "touch") return;
    if ((event.target as Element).closest(OWN_TAP)) return;
    press = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  }

  function up(event: PointerEvent) {
    if (!press) return;
    const tap = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    // Held or dragged: a long press or a swipe, not a tap.
    const tapped = tap.at - press.at < WITHIN_MS && near(tap, press);
    press = null;

    if (!tapped) {
      last = null;
    } else if (last && tap.at - last.at < WITHIN_MS && near(tap, last)) {
      last = null;
      onDoubleTap();
    } else {
      last = tap;
    }
  }

  node.addEventListener("pointerdown", down);
  node.addEventListener("pointerup", up);

  return {
    update(next: DoubleTapParams) {
      ({ onDoubleTap, enabled = true } = next);
    },
    destroy() {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointerup", up);
    },
  };
}
