import { describe, expect, it } from "vitest";
import { fanWindow, type SagaMemberView } from "./saga.js";

const members = Array.from({ length: 9 }, (_, i) => ({
  id: String(i + 1),
})) as SagaMemberView[];

const shown = (focus: string, pointed: string | null = null) =>
  fanWindow(members, focus, pointed)
    .map((x) => x.id)
    .join("");

describe("fanWindow", () => {
  it("keeps the work the saga leads to in the middle, but at the ends", () => {
    expect(shown("5")).toBe("34567");
    expect(shown("1")).toBe("12345");
    expect(shown("9")).toBe("56789");
  });

  it("moves just enough to hold the work pointed at", () => {
    expect(shown("5", "6")).toBe("34567");
    expect(shown("5", "2")).toBe("23456");
    expect(shown("5", "9")).toBe("56789");
  });

  it("fans out a short saga whole", () => {
    expect(fanWindow(members.slice(0, 2), "2", null)).toHaveLength(2);
  });
});
