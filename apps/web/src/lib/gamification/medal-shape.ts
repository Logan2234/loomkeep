import type { AchievementTier } from "@loomkeep/shared/contracts";

/** Half the side of the medal's view box. */
const CENTER = 50;
const STEP_DEGREES = 2;

// The tier reads from the outline alone, for whoever can't tell the metals
// apart: round, scalloped, a sun, then a
// star.
const EDGE: Record<AchievementTier, (angle: number) => number> = {
  bronze: () => 1,
  silver: (angle) => 0.955 + 0.045 * Math.cos(8 * angle),
  gold: (angle) => 1 - 0.12 * Math.abs(Math.sin(6 * angle)) ** 0.8,
  platinum: (angle) =>
    0.91 + 0.06 * Math.cos(8 * angle) + 0.03 * Math.cos(16 * angle),
};

/** The outline of a medal in a 100 by 100 box; not earned, it is round. */
export function medalOutline(
  tier: AchievementTier | null,
  radius: number,
): string {
  const edge = EDGE[tier ?? "bronze"];
  const points: string[] = [];

  for (let degrees = 0; degrees < 360; degrees += STEP_DEGREES) {
    const angle = (degrees * Math.PI) / 180;
    const r = radius * edge(angle);
    const x = (CENTER + r * Math.sin(angle)).toFixed(2);
    const y = (CENTER - r * Math.cos(angle)).toFixed(2);
    points.push(`${x} ${y}`);
  }

  return `M${points.join("L")}Z`;
}
