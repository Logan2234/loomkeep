import { formatNumber } from "#lib/ui/format.js";

const n = (value: number) => formatNumber(value);

/**
 * Colour steps of the episode ratings grid, lowest first (TMDB's /10). In the
 * V2 every step takes the same dark figure, which each ground is light enough
 * for.
 */
export const RATING_BANDS = [
  {
    min: 0,
    cls: "bg-danger text-white",
    v2: "bg-[#f0808f] text-[#14151a]",
    label: () => `< ${n(6)}`,
  },
  {
    min: 6,
    cls: "bg-warning text-white",
    v2: "bg-[#f0a072] text-[#14151a]",
    label: () => `${n(6)} – ${n(7)}`,
  },
  {
    min: 7,
    cls: "bg-accent text-accent-fg",
    v2: "bg-[#f5c65c] text-[#14151a]",
    label: () => `${n(7)} – ${n(7.8)}`,
  },
  {
    min: 7.8,
    cls: "bg-success/70 text-white",
    v2: "bg-[#a9d98a] text-[#14151a]",
    label: () => `${n(7.8)} – ${n(8.5)}`,
  },
  {
    min: 8.5,
    cls: "bg-success text-white",
    v2: "bg-[#5fd3a0] text-[#14151a]",
    label: () => `≥ ${n(8.5)}`,
  },
] as const;

/** The band a rating falls in; null when TMDB has none for the episode. */
export function ratingBand(rating: number | null) {
  if (rating === null) return null;
  return [...RATING_BANDS].reverse().find((band) => rating >= band.min)!;
}
