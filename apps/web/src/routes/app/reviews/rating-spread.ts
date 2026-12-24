import {
  RATING_MAX,
  RATING_MIN,
  RATING_STEP,
} from "@loomkeep/shared/contracts";

/** How many times each rating of the scale was given, from worst to best. */
export function ratingSpread(
  ratings: number[],
): { rating: number; count: number }[] {
  const steps = (RATING_MAX - RATING_MIN) / RATING_STEP + 1;
  return Array.from({ length: steps }, (_, i) => {
    const rating = RATING_MIN + i * RATING_STEP;
    return { rating, count: ratings.filter((x) => x === rating).length };
  });
}
