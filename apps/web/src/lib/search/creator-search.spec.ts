import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import {
  creatorHitHref,
  creatorHitLine,
  creatorInitials,
  parseCreatorQuery,
  rowCreators,
} from "./creator-search";

const hit = (over: Partial<CreatorSearchHitDto>): CreatorSearchHitDto => ({
  source: "tmdb",
  id: "1",
  kind: "PERSON",
  name: "Someone",
  imageUrl: null,
  covers: [],
  role: null,
  knownFor: [],
  country: null,
  developer: false,
  publisher: false,
  strong: true,
  ...over,
});

describe("parseCreatorQuery", () => {
  it("reads a leading @ as a search for people", () => {
    expect(parseCreatorQuery("  @ villeneuve ")).toEqual({
      people: true,
      text: "villeneuve",
    });
    expect(parseCreatorQuery("villeneuve")).toEqual({
      people: false,
      text: "villeneuve",
    });
  });
});

describe("rowCreators", () => {
  const hits = [
    hit({ id: "a", source: "tmdb" }),
    hit({ id: "b", source: "igdb", kind: "STUDIO" }),
    hit({ id: "c", source: "openlibrary", strong: false }),
  ];

  it("keeps a tab to its own catalogue", () => {
    expect(rowCreators(hits, "GAMES", true).map((h) => h.id)).toEqual(["b"]);
    expect(rowCreators(hits, "ALL", true).map((h) => h.id)).toEqual(["a", "b"]);
  });

  it("adds the weak matches on request, up to the row's size", () => {
    expect(rowCreators(hits, "ALL", false).map((h) => h.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(rowCreators(hits, "ALL", false, 2)).toHaveLength(2);
  });
});

describe("creatorHitHref", () => {
  it("opens a person's, a studio's or a franchise's page", () => {
    expect(creatorHitHref(hit({ id: "137427" }))).toBe(
      "/app/people/tmdb/137427",
    );
    expect(creatorHitHref(hit({ source: "openlibrary", id: "OL31353A" }))).toBe(
      "/app/people/openlibrary/OL31353A",
    );
    expect(
      creatorHitHref(hit({ source: "tmdb", kind: "STUDIO", id: "3" })),
    ).toBe("/app/studios/tmdb/3");
    expect(
      creatorHitHref(hit({ source: "igdb", kind: "FRANCHISE", id: "596" })),
    ).toBe("/app/franchises/igdb/596");
  });
});

describe("creatorHitLine", () => {
  it("names a person's trade and what they're known for", () => {
    expect(
      creatorHitLine(
        hit({ role: "DIRECTING", knownFor: ["Premier Contact", "Dune"] }),
      ),
    ).toBe(`${m.creator_group_directing()} · Premier Contact, Dune`);
  });

  it("names an artist and their best-known release, and opens their page (MUS-33)", () => {
    const artist = hit({
      source: "musicbrainz",
      id: "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
      knownFor: ["Discovery"],
    });

    expect(creatorHitLine(artist)).toBe(`${m.creator_artist()} · Discovery`);
    expect(creatorHitHref(artist)).toBe(
      "/app/people/musicbrainz/056e4f3e-d505-4dad-8ec1-d04f521cbb56",
    );
  });

  it("names an author's best-known book and a game company's trade", () => {
    expect(
      creatorHitLine(hit({ source: "openlibrary", knownFor: ["Carrie"] })),
    ).toBe(`${m.book_author()} · Carrie`);
    expect(
      creatorHitLine(
        hit({
          source: "igdb",
          kind: "STUDIO",
          developer: true,
          publisher: true,
        }),
      ),
    ).toBe(m.search_creator_developer_publisher());
  });
});

describe("creatorInitials", () => {
  it("takes the first two words' initials", () => {
    expect(creatorInitials("ursula k. le guin")).toBe("UK");
    expect(creatorInitials("Zendaya")).toBe("Z");
  });
});
