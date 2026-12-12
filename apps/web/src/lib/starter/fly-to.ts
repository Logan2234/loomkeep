import { prefersReducedMotion } from "#lib/ui/motion.js";
import { MODAL_Z_INDEX } from "#lib/ui/overlay-layers.js";

/**
 * A "+1" pill arcing from where a card stood to `target` (a domain's tab),
 * resolving as it lands so the tab can bounce its count.
 */
export function flyTo(from: DOMRect, target: Element, text: string) {
  const to = target.getBoundingClientRect();
  if (prefersReducedMotion() || to.width === 0) return Promise.resolve();
  const pill = document.createElement("span");
  pill.textContent = text;
  pill.setAttribute("aria-hidden", "true");
  pill.className =
    "bg-accent text-accent-fg timecode pointer-events-none fixed rounded-full px-2 py-0.5 text-xs font-bold shadow-[0_0_14px_var(--color-accent)]";
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  pill.style.cssText = `left:${x0}px;top:${y0}px;z-index:${MODAL_Z_INDEX + 1}`;
  document.body.appendChild(pill);
  const dx = to.left + to.width / 2 - x0;
  const dy = to.top + to.height / 2 - y0;
  const flight = pill.animate(
    [
      { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0 },
      {
        transform: `translate(calc(${dx * 0.4}px - 50%), calc(${dy * 0.55 - 40}px - 50%)) scale(1.15)`,
        opacity: 1,
        offset: 0.45,
      },
      {
        transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%)) scale(0.7)`,
        opacity: 0.9,
      },
    ],
    { duration: 650, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
  );
  return flight.finished.then(
    () => pill.remove(),
    () => pill.remove(),
  );
}
