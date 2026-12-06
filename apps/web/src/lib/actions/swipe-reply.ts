import { tapFeedback } from "#lib/native/haptics.js";
import { ownsGesture, SWIPE_EDGE } from "#lib/ui/tab-swipe.js";

const START_AFTER = 10;
const TRIGGER_AT = 56;
const MAX_TRAVEL = 72;
const SETTLE = "transform 180ms ease-out";

type SwipeReplyParams = {
  /** The only way the node travels: 1 rightwards, -1 leftwards. */
  direction: 1 | -1;
  onReply: () => void;
  enabled?: boolean;
};

/**
 * Dragging a message sideways with a finger answers it. The node follows; its
 * parent gets `--swipe` (0 to 1) and `data-armed` for the arrow behind it.
 * The screen's edges are left to the system's back gesture.
 */
export function swipeReply(node: HTMLElement, params: SwipeReplyParams) {
  let { direction, onReply, enabled = true } = params;
  let start: { x: number; y: number; id: number } | null = null;
  let dragging = false;
  let armed = false;
  let swiped = false;

  function show(travel: number) {
    node.style.transform = travel ? `translateX(${travel * direction}px)` : "";
    const host = node.parentElement;
    host?.style.setProperty(
      "--swipe",
      String(Math.min(1, travel / TRIGGER_AT)),
    );
    host?.toggleAttribute("data-armed", travel >= TRIGGER_AT);
  }

  function settle() {
    start = null;
    dragging = false;
    armed = false;
    node.style.transition = SETTLE;
    show(0);
  }

  function down(event: PointerEvent) {
    swiped = false;
    if (!enabled || event.pointerType !== "touch") return;
    const { clientX: x, clientY: y, pointerId: id } = event;
    if (x < SWIPE_EDGE || x > innerWidth - SWIPE_EDGE) return;
    if (ownsGesture(event.target as Element, node)) return;
    start = { x, y, id };
  }

  function move(event: PointerEvent) {
    if (!start || event.pointerId !== start.id) return;
    const dx = (event.clientX - start.x) * direction;
    const dy = Math.abs(event.clientY - start.y);

    if (!dragging) {
      // A vertical drag is the thread scrolling, and the other way isn't ours.
      if (dy > START_AFTER && dy > Math.abs(dx)) start = null;
      else if (dx < -START_AFTER) start = null;
      if (!start || dx < START_AFTER || dx < dy) return;
      dragging = true;
      node.style.transition = "";
      node.setPointerCapture?.(event.pointerId);
    }

    const travel = Math.min(MAX_TRAVEL, Math.max(0, dx));
    if (travel >= TRIGGER_AT && !armed) tapFeedback();
    armed = travel >= TRIGGER_AT;
    show(travel);
  }

  function up() {
    if (!dragging) {
      start = null;
      return;
    }

    const answer = armed;
    swiped = true;
    settle();
    if (answer) onReply();
  }

  function cancel() {
    if (dragging) settle();
    start = null;
  }

  // The click that ends a swipe isn't a tap on what's in the message.
  function click(event: MouseEvent) {
    if (!swiped) return;
    swiped = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function touchAction() {
    node.style.touchAction = enabled ? "pan-y" : "";
  }

  touchAction();
  node.addEventListener("pointerdown", down);
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", up);
  node.addEventListener("pointercancel", cancel);
  node.addEventListener("click", click, true);

  return {
    update(next: SwipeReplyParams) {
      ({ direction, onReply, enabled = true } = next);
      touchAction();
    },
    destroy() {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", cancel);
      node.removeEventListener("click", click, true);
    },
  };
}
