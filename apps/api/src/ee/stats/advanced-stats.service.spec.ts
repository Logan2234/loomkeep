import { vi } from "vitest";
import type { PrismaService } from "../../prisma/prisma.service";
import { RatingService } from "../../reviews/rating.service";
import { AdvancedStatsHolder } from "../../stats/advanced-stats.holder";
import type { VideoStatsService } from "../../stats/video-stats.service";
import type { LicenseService } from "../licensing/license.service";
import { AdvancedStatsService } from "./advanced-stats.service";

function makeService(prisma: unknown = {}, licensed = true) {
  const holder = new AdvancedStatsHolder();
  const videoStats = {
    fetchInProgressStaleness: vi.fn().mockResolvedValue([]),
  } as unknown as VideoStatsService;
  const license = {
    isActive: vi.fn().mockReturnValue(licensed),
  } as unknown as LicenseService;

  return {
    service: new AdvancedStatsService(
      prisma as PrismaService,
      {
        getRatings: vi.fn().mockResolvedValue(new Map()),
      } as unknown as RatingService,
      videoStats,
      license,
      holder,
    ),
    holder,
  };
}

describe("AdvancedStatsService", () => {
  it("hands itself to the core at startup", () => {
    const { service, holder } = makeService();
    expect(holder.source).toBe(service);
  });

  it("computes nothing on an unlicensed instance", async () => {
    const { service } = makeService({}, false);

    expect(service.music({ entries: [] })).toBeNull();
    await expect(service.social("user-1")).resolves.toBeNull();
  });

  it("answers no relisten share without a listen", () => {
    const { service } = makeService();

    expect(
      service.music({
        entries: [
          {
            title: "Sea Change",
            artists: ["Beck"],
            albumType: "Album",
            listened: false,
            relistens: 0,
          },
        ],
      }),
    ).toMatchObject({ topArtists: [], mostRelistened: [], relistenShare: 0 });
  });

  it("ranks artists by listens, the most relistened albums, and release types", () => {
    const { service } = makeService();

    expect(
      service.music({
        entries: [
          {
            title: "Odelay",
            artists: ["Air", "Beck"],
            albumType: "Album",
            listened: true,
            relistens: 0,
          },
          {
            title: "Moon Safari",
            artists: ["Air"],
            albumType: null,
            listened: true,
            relistens: 3,
          },
          {
            title: "Sea Change",
            artists: ["Beck"],
            albumType: "Album",
            listened: false,
            relistens: 0,
          },
        ],
      }),
    ).toEqual({
      topArtists: [
        { label: "Air", count: 5 },
        { label: "Beck", count: 1 },
      ],
      releaseTypeSplit: [
        { label: "Album", count: 2 },
        { label: "Other", count: 1 },
      ],
      mostRelistened: [{ label: "Moon Safari", count: 3 }],
      relistenShare: 3 / 5,
    });
  });

  it("weighs a movie's genres by how many times it was watched", async () => {
    const { service } = makeService({
      movieReplay: { count: vi.fn().mockResolvedValue(1) },
    });

    const video = await service.video("user-1", {
      episodeWatches: [
        {
          watchedAt: null,
          genres: ["Drama"],
          mediaItemId: "series-1",
          originCountries: ["GB"],
          minutes: 50,
        },
      ],
      completedMovies: [
        {
          mediaItemId: "movie-1",
          originCountries: ["US"],
          title: "Arrival",
          runtimeMin: 116,
          genres: ["Drama"],
          href: "/app/media/movie/1",
          viewings: 2,
        },
      ],
    });

    expect(video?.genres).toEqual([{ genre: "Drama", count: 3 }]);
    expect(video?.longestFilm).toEqual({
      title: "Arrival",
      minutes: 116,
      href: "/app/media/movie/1",
    });
  });

  // These verify PostgreSQL filtering; the util specs cover the aggregates.

  it("excludes specials and unwatched rows in the temporal query, not in memory", async () => {
    // EpisodeWatch is the one table that grows without bound here: loading
    // every row the account ever recorded and then filtering it is what made
    // this the heaviest page in the app.
    const findMany = vi.fn().mockResolvedValue([]);
    const { service } = makeService({
      episodeWatch: { findMany },
      user: { findUnique: vi.fn().mockResolvedValue(null) },
    });

    await service.videoTemporal("user-1", "ALL");

    expect(findMany.mock.calls[0][0].where).toEqual({
      userId: "user-1",
      watchedAt: { not: null },
      episode: { season: { number: { not: 0 } } },
    });
  });

  it("totals the list counts the database grouped, rather than loading them", async () => {
    const groupBy = vi.fn().mockResolvedValue([
      { visibility: "PUBLIC", _count: { _all: 3 } },
      { visibility: "PRIVATE", _count: { _all: 2 } },
      { visibility: "UNLISTED", _count: { _all: 1 } },
    ]);
    const { service } = makeService({
      review: { findMany: vi.fn().mockResolvedValue([]) },
      comment: { findMany: vi.fn().mockResolvedValue([]) },
      commentReaction: { count: vi.fn().mockResolvedValue(0) },
      list: { groupBy },
      follow: { findMany: vi.fn().mockResolvedValue([]) },
    });

    const dto = await service.social("user-1");

    expect(groupBy).toHaveBeenCalledWith({
      by: ["visibility"],
      where: { userId: "user-1" },
      _count: { _all: true },
    });
    expect(dto?.listsWritten).toBe(6);
    expect(dto?.listsPublicCount).toBe(3);
  });
});
