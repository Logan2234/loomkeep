import { isUiV2 } from "#lib/shell/ui-version.js";
import { prefersReducedMotion } from "./motion.js";

const ROWS = ':is([role^="menuitem"], [role="option"])';
const STEP_MS = 28;
const MAX_ROWS = 10;

/**
 * A menu's rows come down one after the other, then one ground follows the
 * pointer from row to row instead of each row having its own (V2). `mark` is
 * that ground, a child of the panel.
 */
export function menuRows(panel: HTMLElement, mark: () => HTMLElement | null) {
  if (!isUiV2()) return;

  if (!prefersReducedMotion()) {
    [...panel.querySelectorAll<HTMLElement>(ROWS)]
      .slice(0, MAX_ROWS)
      .forEach((row, i) =>
        row.animate?.(
          [
            { opacity: 0, translate: "0 -7px" },
            { opacity: 1, translate: "0 0" },
          ],
          {
            duration: 200,
            delay: i * STEP_MS,
            easing: "ease-out",
            fill: "backwards",
          },
        ),
      );
  }

  let marked: HTMLElement | null = null;

  function leave() {
    marked?.classList.remove("menu-marked");
    marked = null;
    mark()?.style.setProperty("opacity", "0");
  }

  function follow(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    const row = (event.target as Element).closest<HTMLElement>(ROWS);
    const ground = mark();
    if (row === marked) return;
    leave();
    // A submenu inside the panel has rows of its own.
    if (!row || !ground || row.closest(".menu-panel") !== panel) return;
    if (row.matches(":disabled, [aria-disabled='true']")) return;

    const box = panel.getBoundingClientRect();
    const at = row.getBoundingClientRect();
    // The panel may still be growing.
    const zoom = box.width / panel.offsetWidth || 1;
    Object.assign(ground.style, {
      opacity: "1",
      translate: `${(at.left - box.left) / zoom - panel.clientLeft}px ${(at.top - box.top) / zoom - panel.clientTop}px`,
      width: `${at.width / zoom}px`,
      height: `${at.height / zoom}px`,
      borderRadius: getComputedStyle(row).borderRadius,
    });
    row.classList.add("menu-marked");
    marked = row;
  }

  panel.addEventListener("pointerover", follow);
  panel.addEventListener("pointerleave", leave);
  panel.addEventListener("scroll", leave, true);
  return {
    destroy() {
      panel.removeEventListener("pointerover", follow);
      panel.removeEventListener("pointerleave", leave);
      panel.removeEventListener("scroll", leave, true);
    },
  };
}
