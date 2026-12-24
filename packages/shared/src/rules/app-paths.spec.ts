import { describe, expect, it } from "vitest";
import {
  listPath,
  parseWorkPath,
  profilePath,
  workPath,
  type WorkPage,
} from "./app-paths";

const PAGES: [string, WorkPage][] = [
  ["/app/media/movie/603", { domain: "MEDIA", type: "MOVIE", sourceId: "603" }],
  [
    "/app/media/series/95396",
    { domain: "MEDIA", type: "SERIES", sourceId: "95396" },
  ],
  ["/app/media/anime/21", { domain: "MEDIA", type: "ANIME", sourceId: "21" }],
  ["/app/games/1942", { domain: "GAMES", sourceId: "1942" }],
  ["/app/books/OL893415W", { domain: "BOOKS", sourceId: "OL893415W" }],
  [
    "/app/music/f5093c06-23e3-404f-aeaa-40f72885ee3a",
    { domain: "MUSIC", sourceId: "f5093c06-23e3-404f-aeaa-40f72885ee3a" },
  ],
];

describe("work paths", () => {
  // Written out: saved notifications and messages hold these exact strings.
  it.each(PAGES)("builds and reads back %s", (path, page) => {
    expect(workPath(page)).toBe(path);
    expect(parseWorkPath(path)).toEqual(page);
  });

  it.each([
    "/app/media/603",
    "/app/media/podcast/1",
    "/app/people/tmdb/1",
    "/app/games",
    "/app/games/1942/edit",
    "/app/games/1942?tab=reviews",
    "/app/games/1942#s1",
    "/games/1942",
    "https://loomkeep.app/app/games/1942",
  ])("reads no work in %s", (path) => {
    expect(parseWorkPath(path)).toBeNull();
  });
});

describe("profilePath", () => {
  it("keeps a plain username as is, and escapes one a URL would cut", () => {
    expect(profilePath("lea.b_2-x")).toBe("/app/u/lea.b_2-x");
    expect(profilePath("a/b?c")).toBe("/app/u/a%2Fb%3Fc");
  });
});

describe("listPath", () => {
  it("points at the list's page", () => {
    expect(listPath("l1")).toBe("/app/lists/l1");
  });
});
