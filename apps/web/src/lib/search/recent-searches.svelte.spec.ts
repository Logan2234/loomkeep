import { beforeEach, describe, expect, it } from "vitest";
import {
  forgetSearch,
  readRecentSearches,
  rememberCreator,
  rememberSearch,
  type RecentCreator,
} from "./recent-searches";

const VILLENEUVE: RecentCreator = {
  href: "/app/people/tmdb/137427",
  name: "Denis Villeneuve",
  kind: "PERSON",
  imageUrl: null,
  source: "tmdb",
};

describe("recent searches", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the six newest terms, newest first", () => {
    for (const term of ["a", "b", "c", "d", "e", "f", "g"]) {
      rememberSearch(term);
    }

    expect(readRecentSearches()).toEqual(["g", "f", "e", "d", "c", "b"]);
  });

  it("moves a term searched again back to the top, whatever its case", () => {
    rememberSearch("Dune");
    rememberSearch("Alien");

    expect(rememberSearch(" dune ")).toEqual(["dune", "Alien"]);
  });

  it("ignores an empty search and forgets a term on request", () => {
    rememberSearch("Dune");

    expect(rememberSearch("   ")).toEqual(["Dune"]);
    expect(forgetSearch("Dune")).toEqual([]);
  });

  it("survives something unreadable in storage", () => {
    localStorage.setItem("lk-recent-searches", "{");

    expect(readRecentSearches()).toEqual([]);
  });

  it("keeps an opened creator among the terms, once", () => {
    rememberSearch("villeneuve");
    rememberCreator(VILLENEUVE);
    rememberSearch("dune");

    expect(rememberCreator(VILLENEUVE)).toEqual([
      VILLENEUVE,
      "dune",
      "villeneuve",
    ]);
    expect(forgetSearch(VILLENEUVE)).toEqual(["dune", "villeneuve"]);
  });

  it("drops a stored creator that doesn't link into the app", () => {
    localStorage.setItem(
      "lk-recent-searches",
      JSON.stringify(["dune", { href: "https://evil.example", name: "X" }]),
    );

    expect(readRecentSearches()).toEqual(["dune"]);
  });
});
