import { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { vi } from "vitest";
import { MediaDiscoverService } from "./media-discover.service";
import type { MediaProgressService } from "./media-progress.service";
import type { TmdbProvider } from "./providers/tmdb.provider";

const netflix = { id: 8, name: "Netflix", logoUrl: "n.png" };
const prime = { id: 119, name: "Prime Video", logoUrl: "p.png" };

const title = (
  sourceId: string,
  popularity: number,
  type: MediaType = MediaType.MOVIE,
) => ({
  source: CatalogSource.TMDB,
  sourceId,
  type,
  title: `Title ${sourceId}`,
  year: 2026,
  coverUrl: null,
  isAdult: false,
  popularity,
});

function makeService(
  providerIds: number[],
  discoverOnService: TmdbProvider["discoverOnService"] = vi
    .fn()
    .mockResolvedValue({ items: [], hasMore: false }),
) {
  const tmdb = {
    listWatchProviders: vi.fn().mockResolvedValue([netflix, prime]),
    discoverOnService,
    nowPlaying: vi
      .fn()
      .mockResolvedValue({ items: [title("50", 1)], hasMore: true }),
    trendingPage: vi.fn(),
  } as unknown as TmdbProvider;
  const progress = {
    myServices: vi.fn().mockResolvedValue({ region: "FR", providerIds }),
  } as unknown as MediaProgressService;
  return new MediaDiscoverService(tmdb, progress);
}

describe("MediaDiscoverService", () => {
  it("offers only the cinema and trending shelves without a service", async () => {
    const result = await makeService([]).shelves("u1");

    expect(result).toEqual({
      region: "FR",
      hasServices: false,
      shelves: ["cinema", "trending"],
    });
  });

  it("treats services not listed in the user's country as none", async () => {
    // 337 is Disney+, which this region's list leaves out.
    const result = await makeService([337]).shelves("u1");

    expect(result.hasServices).toBe(false);
    expect(result.shelves).toEqual(["cinema", "trending"]);
  });

  it("offers the four shelves with a service of the country", async () => {
    const result = await makeService([337, 8]).shelves("u1");

    expect(result.hasServices).toBe(true);
    expect(result.shelves).toEqual(["new", "popular", "cinema", "trending"]);
  });

  it("merges each service's titles by popularity, a shared one under the first service picked", async () => {
    const discover = vi.fn(async (kind: "movie" | "tv", providerId: number) => {
      if (kind === "tv") return { items: [], hasMore: false };
      return providerId === prime.id
        ? { items: [title("1", 5), title("2", 9)], hasMore: true }
        : { items: [title("1", 5), title("3", 7)], hasMore: false };
    });

    const result = await makeService([119, 8], discover).shelf(
      "u1",
      "new",
      2,
      "fr",
    );

    expect(
      result.items.map((i) => [i.sourceId, i.provider?.name ?? null]),
    ).toEqual([
      ["2", "Prime Video"],
      ["3", "Netflix"],
      ["1", "Prime Video"],
    ]);
    expect(result.items[0]).not.toHaveProperty("popularity");
    expect(result.hasMore).toBe(true);
    expect(discover).toHaveBeenCalledWith("movie", 8, "FR", "recent", 2, "fr");
    expect(discover).toHaveBeenCalledWith("tv", 119, "FR", "recent", 2, "fr");
  });

  it("alternates films and series, whose popularity TMDB scores apart", async () => {
    const discover = vi.fn(async (kind: "movie" | "tv") =>
      kind === "movie"
        ? { items: [title("m1", 5), title("m2", 4)], hasMore: false }
        : {
            items: [
              title("s1", 900, MediaType.SERIES),
              title("s2", 800, MediaType.SERIES),
              title("s3", 700, MediaType.SERIES),
            ],
            hasMore: false,
          },
    );

    const result = await makeService([8], discover).shelf("u1", "popular", 1);

    expect(result.items.map((i) => i.sourceId)).toEqual([
      "m1",
      "s1",
      "m2",
      "s2",
      "s3",
    ]);
  });

  it("asks for the older catalogue on the popular shelf", async () => {
    const discover = vi.fn().mockResolvedValue({ items: [], hasMore: false });

    await makeService([8], discover).shelf("u1", "popular", 1);

    expect(discover).toHaveBeenCalledWith(
      "movie",
      8,
      "FR",
      "older",
      1,
      undefined,
    );
  });

  it("answers an empty services shelf without a service, asking TMDB nothing", async () => {
    const discover = vi.fn();

    const result = await makeService([], discover).shelf("u1", "new", 1);

    expect(result).toEqual({ items: [], hasMore: false });
    expect(discover).not.toHaveBeenCalled();
  });

  it("gives cinema titles no service", async () => {
    const result = await makeService([8]).shelf("u1", "cinema", 1);

    expect(result).toEqual({
      items: [expect.objectContaining({ sourceId: "50", provider: null })],
      hasMore: true,
    });
  });
});
