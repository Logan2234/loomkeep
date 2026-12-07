import { describe, expect, it } from "vitest";
import { visibleOthers } from "./bilan-others";

const NAMES: Record<number, string> = {
  15: "Hulu",
  9: "Amazon Prime Video",
  2100: "Amazon Prime Video Free with Ads",
  337: "Disney Plus",
  283: "Crunchyroll",
};

describe("visibleOthers", () => {
  it("names three services, leaving out unnamed ones and variants", () => {
    const others = [1796, 15, 9, 2100, 337, 283].map((providerId) => ({
      providerId,
    }));

    expect(visibleOthers(others, (id) => NAMES[id]).map((o) => o.name)).toEqual(
      ["Hulu", "Amazon Prime Video", "Disney Plus"],
    );
  });
});
