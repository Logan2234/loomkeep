import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { dominant, thumbnail } from "./poster-tint";
import {
  kindLabel,
  nextDomain,
  nextTierLot,
  starterActions,
  tierOf,
} from "./starter-deck";

describe("tierOf", () => {
  it("frames the lots in bronze from 3, silver from 5, gold from 10, platinum from 20", () => {
    expect([1, 2, 3, 4, 5, 9, 10, 19, 20, 40].map(tierOf)).toEqual([
      null,
      null,
      "bronze",
      "bronze",
      "silver",
      "silver",
      "gold",
      "gold",
      "platinum",
      "platinum",
    ]);
  });

  it("names the lot of the next frame, none past platinum", () => {
    expect(nextTierLot(1)).toBe(3);
    expect(nextTierLot(3)).toBe(5);
    expect(nextTierLot(7)).toBe(10);
    expect(nextTierLot(10)).toBe(20);
    expect(nextTierLot(20)).toBeNull();
  });
});

describe("music in the starter deck", () => {
  it("deals albums with listening words, after books", () => {
    expect(starterActions("MUSIC").map((action) => action.label)).toEqual([
      m.starter_seen_music(),
      m.starter_want_music(),
      m.starter_skip_music(),
    ]);
    expect(kindLabel("ALBUM")).toBe(m.music_album());
    expect(nextDomain("BOOKS", ["MEDIA", "BOOKS", "MUSIC"])).toBe("MUSIC");
  });
});

describe("podcasts in the starter deck", () => {
  it("deals shows to follow, after music", () => {
    expect(starterActions("PODCASTS").map((action) => action.label)).toEqual([
      m.starter_seen_podcasts(),
      m.starter_want_podcasts(),
      m.starter_skip_podcasts(),
    ]);
    expect(kindLabel("PODCAST")).toBe(m.podcast_kind());
    expect(nextDomain("MUSIC", ["MEDIA", "MUSIC", "PODCASTS"])).toBe(
      "PODCASTS",
    );
  });
});

describe("dominant", () => {
  const pixels = (...rgb: [number, number, number][]) =>
    new Uint8ClampedArray(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));

  it("takes the colourful pixels' hue, ignoring greys", () => {
    expect(dominant(pixels([200, 30, 30], [128, 128, 128], [10, 10, 10]))).toBe(
      "hsl(0 70% 60%)",
    );
  });

  it("has nothing to say of a grey poster", () => {
    expect(dominant(pixels([128, 128, 128], [20, 20, 20]))).toBeNull();
  });
});

describe("thumbnail", () => {
  it("asks each catalogue for its smallest poster", () => {
    expect(thumbnail("https://image.tmdb.org/t/p/w500/a.jpg")).toBe(
      "https://image.tmdb.org/t/p/w92/a.jpg",
    );
    expect(
      thumbnail("https://images.igdb.com/igdb/image/upload/t_cover_big/c.jpg"),
    ).toBe("https://images.igdb.com/igdb/image/upload/t_thumb/c.jpg");
    expect(thumbnail("https://covers.openlibrary.org/b/id/1-M.jpg")).toBe(
      "https://covers.openlibrary.org/b/id/1-S.jpg",
    );
  });

  it("falls back to its own address for any other host", () => {
    expect(thumbnail("https://example.org/p.jpg")).toBe(
      "https://example.org/p.jpg?tint",
    );
  });
});
