import { itemHref, itemHrefOrNull } from "./item-href.util";

const item = {
  canonicalSource: "IGDB",
  externalIds: [
    { source: "STEAM", externalId: "1145360" },
    { source: "IGDB", externalId: "267011" },
  ],
};

describe("itemHref", () => {
  it("builds a route under /app, from the canonical id", () => {
    expect(itemHref("GAMES", item)).toBe("/app/games/267011");
    expect(itemHref("MEDIA", { ...item, type: "SERIES" })).toBe(
      "/app/media/series/267011",
    );
  });
});

describe("itemHrefOrNull", () => {
  it("gives no route to an item without its canonical id", () => {
    expect(itemHrefOrNull("GAMES", item)).toBe("/app/games/267011");
    expect(itemHrefOrNull("GAMES", { ...item, externalIds: [] })).toBeNull();
  });
});
