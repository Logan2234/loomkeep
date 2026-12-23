import { describe, expect, it } from "vitest";
import { precachedAssets } from "./precache";

describe("precachedAssets", () => {
  it("leaves the third-party notices out of the offline cache", () => {
    expect(
      precachedAssets([
        { path: "/favicon.svg" },
        { path: "/THIRD_PARTY_NOTICES.txt" },
      ]),
    ).toEqual([{ path: "/favicon.svg" }]);
  });
});
