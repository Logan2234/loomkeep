import { expect, it } from "vitest";
import { ratingSpread } from "./rating-spread";

it("counts every step of the scale, zero and empty ones included", () => {
  const spread = ratingSpread([0, 8.5, 8.5, 10]);

  expect(spread).toHaveLength(21);
  expect(spread[0]).toEqual({ rating: 0, count: 1 });
  expect(spread[17]).toEqual({ rating: 8.5, count: 2 });
  expect(spread[18]).toEqual({ rating: 9, count: 0 });
  expect(spread[20]).toEqual({ rating: 10, count: 1 });
});
