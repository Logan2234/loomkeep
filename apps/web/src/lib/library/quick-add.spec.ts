import { describe, expect, it } from "vitest";

describe("anime quick-add metadata", () => {
  it("uses the French singular kind label for one anime", async () => {
    const { getLocale, overwriteGetLocale } =
      await import("#lib/paraglide/runtime.js");
    const originalGetLocale = getLocale;
    const { quickAddDomain } = await import("./quick-add");
    overwriteGetLocale(() => "fr");

    try {
      expect(
        quickAddDomain({ domain: "MEDIA", type: "ANIME", sourceId: "20" }).view(
          {
            title: "Naruto",
            coverUrl: null,
            year: 2002,
            entry: null,
          },
        ).meta[0],
      ).toBe("Animé");
    } finally {
      overwriteGetLocale(originalGetLocale);
    }
  });
});
