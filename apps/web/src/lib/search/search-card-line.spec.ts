import { describe, expect, it } from "vitest";
import { cardLine } from "./search-card-line";

describe("cardLine", () => {
  it("keeps a separator on the line of what it follows, and skips what is unknown", () => {
    expect(cardLine("Frank Herbert", 1965)).toBe("Frank Herbert\u00a0· 1965");
    expect(cardLine(undefined, 1965)).toBe("1965");
    expect(cardLine(undefined, null)).toBe("");
  });
});
