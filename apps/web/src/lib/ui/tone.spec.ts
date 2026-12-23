import { describe, expect, it } from "vitest";
import { toneClasses } from "./tone";

describe("toneClasses", () => {
  it("tints the background, unless outlined", () => {
    expect(toneClasses("danger")).toBe(
      "border-danger/40 text-danger bg-danger/10",
    );
    expect(toneClasses("danger", true)).toBe("border-danger/40 text-danger");
    expect(toneClasses("neutral")).toBe("border-border text-dim bg-surface-2");
  });
});
