import { prefersReducedMotion } from "#lib/ui/motion.js";
import { MODAL_Z_INDEX } from "#lib/ui/overlay-layers.js";
import type { SwipeDirection } from "./swipe-deck";

/** What a throw leaves behind, by the tone of its answer. */
export type ParticleTone = "dim" | "accent" | "success";

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

const SPARKS = ["#5BD6A0", "#B6F5D6", "#2FBF83"];
const SAND = ["#F5B841", "#E7A12A", "#FFD98A"];
const DUST = "#9AA0AE";

/**
 * A short burst from the card's leading edge: green sparks streaking ahead
 * (success), sand grains thrown up then falling (accent), a grey dust puff
 * spreading out (dim). Drawn on a canvas over the page, removed once spent.
 */
export function burst(
  direction: SwipeDirection,
  rect: DOMRect,
  tone: ParticleTone,
) {
  if (prefersReducedMotion()) return;
  const canvas = document.createElement("canvas");
  const ratio = window.devicePixelRatio || 1;
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${MODAL_Z_INDEX + 1}`;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(ratio, ratio);

  const side = direction === "left" ? -1 : direction === "right" ? 1 : 0;
  const cx = rect.left + rect.width / 2 + (side * rect.width) / 3;
  const cy =
    direction === "up"
      ? rect.top + rect.height * 0.2
      : rect.top + rect.height / 2;
  const count = tone === "dim" ? 22 : 38;
  const bits: Bit[] = Array.from({ length: count }, (_, i) => {
    const spread = (Math.random() - 0.5) * rect.height * 0.6;

    if (tone === "success") {
      return {
        x: cx,
        y: cy + spread,
        vx: side * (3 + Math.random() * 6) || (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 4,
        life: 1,
        size: 2,
        color: SPARKS[i % 3],
      };
    }

    if (tone === "accent") {
      return {
        x: cx + (Math.random() - 0.5) * rect.width * 0.7,
        y: cy,
        vx: (Math.random() - 0.5) * 2.4,
        vy: -3 - Math.random() * 4,
        life: 1,
        size: 2.4,
        color: SAND[i % 3],
      };
    }

    return {
      x: cx,
      y: cy + spread * 0.8,
      vx: (side || 1) * (1 + Math.random() * 2.5),
      vy: (Math.random() - 0.5) * 1.2,
      life: 1,
      size: 4 + Math.random() * 7,
      color: DUST,
    };
  });

  const frame = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = false;

    for (const bit of bits) {
      if (bit.life <= 0) continue;
      alive = true;
      bit.x += bit.vx;
      bit.y += bit.vy;

      if (tone === "success") {
        bit.vx *= 0.94;
        bit.vy *= 0.94;
        bit.life -= 0.035;
        ctx.globalAlpha = bit.life;
        ctx.strokeStyle = bit.color;
        ctx.lineWidth = bit.size;
        ctx.beginPath();
        ctx.moveTo(bit.x, bit.y);
        ctx.lineTo(bit.x - bit.vx * 2.2, bit.y - bit.vy * 2.2);
        ctx.stroke();
      } else if (tone === "accent") {
        bit.vy += 0.22;
        bit.life -= 0.02;
        ctx.globalAlpha = Math.min(1, bit.life * 1.4);
        ctx.fillStyle = bit.color;
        ctx.fillRect(bit.x, bit.y, bit.size, bit.size);
      } else {
        bit.vx *= 0.96;
        bit.size += 0.35;
        bit.life -= 0.03;
        ctx.globalAlpha = bit.life * 0.35;
        ctx.fillStyle = bit.color;
        ctx.beginPath();
        ctx.arc(bit.x, bit.y, bit.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (alive) requestAnimationFrame(frame);
    else canvas.remove();
  };

  requestAnimationFrame(frame);
}
