import { describe, expect, it } from "vitest";
import { chipScore } from "./chip-score";

describe("chipScore", () => {
  it.each([
    ["8.1/10 (1234)", { value: "8.1", outOf: null, votes: "1234" }],
    ["8.0", { value: "8.0", outOf: null, votes: null }],
    ["88% (2.3k)", { value: "88 %", outOf: null, votes: "2.3k" }],
    ["4.3/5", { value: "4.3", outOf: 5, votes: null }],
  ])("reads %s", (raw, expected) => {
    expect(chipScore(raw)).toEqual(expected);
  });

  it("shows a score it can't read as it came", () => {
    expect(chipScore("Certified")).toEqual({
      value: "Certified",
      outOf: null,
      votes: null,
    });
  });
});
