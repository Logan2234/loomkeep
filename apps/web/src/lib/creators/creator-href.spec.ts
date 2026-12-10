import { describe, expect, it } from "vitest";
import { creatorHref, studioHref, workHref } from "./creator-href";

describe("creatorHref", () => {
  it("links a TMDB person or an Open Library author to their page", () => {
    expect(creatorHref({ source: "tmdb", id: "137427" })).toBe(
      "/app/people/tmdb/137427",
    );
    expect(creatorHref({ source: "openlibrary", id: "OL25712A" })).toBe(
      "/app/people/openlibrary/OL25712A",
    );
  });

  it("gives no link for a source without person pages yet", () => {
    expect(creatorHref({ source: "igdb", id: "95185" })).toBeNull();
    expect(creatorHref({ source: "igdb", id: "70" })).toBeNull();
  });
});

describe("studioHref", () => {
  it("sends a company and a network to separate pages, their TMDB ids overlapping", () => {
    expect(studioHref("COMPANY", { source: "tmdb", id: "3268" })).toBe(
      "/app/studios/tmdb/3268",
    );
    expect(studioHref("NETWORK", { source: "tmdb", id: "49" })).toBe(
      "/app/networks/tmdb/49",
    );
  });

  it("links an IGDB game company to its page; IGDB has no networks", () => {
    expect(studioHref("COMPANY", { source: "igdb", id: "1012" })).toBe(
      "/app/studios/igdb/1012",
    );
    expect(studioHref("NETWORK", { source: "igdb", id: "1012" })).toBeNull();
  });
});

describe("workHref", () => {
  it("sends a game listed on a company page to the game's page", () => {
    expect(
      workHref({
        domain: "GAMES",
        type: null,
        sourceId: "119133",
      } as Parameters<typeof workHref>[0]),
    ).toBe("/app/games/119133");
  });
});
