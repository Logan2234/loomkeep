/** Where a card can be thrown. */
export type SwipeDirection = "left" | "right" | "up";

/** How far a card must travel, in pixels, to count as thrown. */
const THROW_X = 100;
const THROW_UP = 90;

/**
 * Where a card let go at this offset from where it was grabbed goes, or null
 * if it falls back into place. Up wins only over a smaller sideways drift.
 */
export function thrownTo(dx: number, dy: number): SwipeDirection | null {
  if (-dy > THROW_UP && -dy > Math.abs(dx)) return "up";
  if (dx > THROW_X) return "right";
  if (dx < -THROW_X) return "left";
  return null;
}

/** The direction a drag is heading for, to show its stamp as it goes. */
export function heading(dx: number, dy: number): SwipeDirection | null {
  if (-dy > Math.abs(dx)) return dy < 0 ? "up" : null;
  if (dx > 0) return "right";
  if (dx < 0) return "left";
  return null;
}

/** How sure a drag is of its direction, from 0 to 1: its stamp's opacity. */
export function headingStrength(dx: number, dy: number): number {
  const toward = heading(dx, dy);
  if (toward === "up") return Math.min(-dy / THROW_UP, 1);
  if (toward) return Math.min(Math.abs(dx) / THROW_X, 1);
  return 0;
}

const KEY_DIRECTION: Record<string, SwipeDirection> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
};

/** The direction an arrow key throws the card, if any. */
export function keyDirection(key: string): SwipeDirection | null {
  return KEY_DIRECTION[key] ?? null;
}

/** Below this travel, in pixels, letting go of a card is a tap, not a drag. */
const TAP_SLOP = 6;

/** Whether a press that moved this far was a tap (to flip the card). */
export function isTap(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) < TAP_SLOP;
}

/** Degrees the phone leans, from how it was first held, for a full tilt. */
const LEAN = 25;

/**
 * Where a foil card's sheen sits, 0 to 1 each way, from the phone's lean
 * (`beta` forward, `gamma` sideways) since it was first held at `rest`.
 */
export function leanTilt(
  beta: number,
  gamma: number,
  rest: { beta: number; gamma: number },
): { x: number; y: number } {
  const unit = (degrees: number) =>
    Math.min(1, Math.max(0, 0.5 + degrees / (2 * LEAN)));
  return { x: unit(gamma - rest.gamma), y: unit(beta - rest.beta) };
}
