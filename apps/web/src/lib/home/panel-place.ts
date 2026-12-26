export const PANEL_WIDTH = 368;
const GAP = 16;
/** How far past the grid it may go: the page has a margin there. */
const OVERHANG = 24;

export interface WidgetBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Right of the widget, else left of it, else under it when it takes the whole
 * width; `origin` is the corner it opens from.
 */
export function besideWidget(
  box: WidgetBox,
  room: number,
): { left: number; top: number; origin: string } {
  const after = box.left + box.width + GAP;
  if (after + PANEL_WIDTH <= room + OVERHANG)
    return { left: after, top: box.top, origin: "0 0" };

  const before = box.left - GAP - PANEL_WIDTH;
  if (before >= -OVERHANG)
    return { left: before, top: box.top, origin: "100% 0" };

  return {
    left: Math.max(0, box.left + box.width - PANEL_WIDTH),
    top: box.top + box.height + GAP,
    origin: "100% 0",
  };
}
