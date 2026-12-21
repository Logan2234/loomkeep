import { itemHref } from "./entry-export.util";

describe("itemHref", () => {
  it("builds a route under /app, where the web screens live", () => {
    const item = {
      canonicalSource: "IGDB",
      externalIds: [{ source: "IGDB", externalId: "267011" }],
    };

    expect(itemHref("games", item)).toBe("/app/games/267011");
    expect(itemHref("media/series", item)).toBe("/app/media/series/267011");
  });
});
