import {
  RATING_MAX,
  RATING_MIN,
  RATING_STEP,
} from "@loomkeep/shared/contracts";

/**
 * The rating under a pointer, `x` pixels into a track. The first pixels stand
 * for 0, a real score that no bar shows.
 */
export function ratingAt(x: number, width: number): number {
  if (width <= 0) return RATING_MIN;
  const ZERO_PX = 4;
  // A little ahead of the pointer, so the bar under it is the last one lit.
  const share = x > ZERO_PX ? x / width + 0.018 : 0;
  const steps = Math.round((share * (RATING_MAX - RATING_MIN)) / RATING_STEP);
  return Math.min(
    RATING_MAX,
    Math.max(RATING_MIN, RATING_MIN + steps * RATING_STEP),
  );
}

/** How tall a bar stands, as a share of the wave's height. */
export function barHeight(
  index: number,
  count: number,
  wave: {
    /** The rating, in bars. */
    crest: number;
    unset: boolean;
    hovered: boolean;
    /** 0 to 1 while a commit's ripple crosses the bars, more once past. */
    ripple: number;
  },
): number {
  const at = index + 1;
  let height = 0.2 + 0.1 * (index / (count - 1));

  if (!wave.unset) {
    const away = at - wave.crest;
    if (at <= wave.crest + 0.3) height += 0.12;
    height +=
      (wave.hovered ? 0.62 : 0.34) *
      Math.exp(-(away * away) / (wave.hovered ? 9 : 5));
  }

  if (wave.ripple < 1.3) {
    const front = wave.ripple * (count + 6) - 3;
    height +=
      0.45 *
      Math.exp(-((at - front) ** 2) / 6) *
      (at <= wave.crest + 1 ? 1 : 0.25);
  }

  return Math.min(1, height);
}

const COPPER = [150, 84, 38];
const AMBER = [232, 146, 52];
const GOLD = [255, 205, 96];

/** From copper to gold, along the scale. */
export function barHeat(share: number): string {
  const mix = (a: number[], b: number[], t: number) =>
    a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(" ");
  return `rgb(${share < 0.5 ? mix(COPPER, AMBER, share * 2) : mix(AMBER, GOLD, share * 2 - 1)})`;
}
