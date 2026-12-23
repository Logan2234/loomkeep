import { parseReleaseKey, releaseKey } from "./release-dedupe-key.util";

describe("release dedupe key", () => {
  it.each(["episode", "movie", "game", "album"] as const)(
    "reads back the %s it was built from",
    (kind) => {
      expect(parseReleaseKey(releaseKey(kind, "id-1"))).toEqual({
        kind,
        id: "id-1",
      });
    },
  );

  // Rows written before this helper existed must still be read.
  it("keeps the stored format", () => {
    expect(releaseKey("episode", "e1")).toBe("episode:e1");
  });

  it("answers null for another alert's key, or none", () => {
    expect(parseReleaseKey("saga-sequel:TMDB:1:2")).toBeNull();
    expect(parseReleaseKey("follow:u1")).toBeNull();
    expect(parseReleaseKey(null)).toBeNull();
  });
});
