import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import { AdvancedStatsHolder } from "./advanced-stats.holder";
import { VideoStatsService } from "./video-stats.service";

function makeServiceWith(prisma: unknown): VideoStatsService {
  return new VideoStatsService(
    prisma as PrismaService,
    {} as unknown as RatingService,
    new AdvancedStatsHolder(),
  );
}

describe("VideoStatsService — advanced statistics", () => {
  it("serves the locked shape of the whole temporal section without ee/", async () => {
    const dto = await makeServiceWith({}).getVideoTemporal(
      "user-1",
      "ALL",
      true,
    );

    expect(dto.heatmap).toEqual([]);
    expect(dto.byWeekday).toHaveLength(7);
    expect(dto.byHour).toHaveLength(24);
    expect(dto.byHour.every((b) => b.count === 0)).toBe(true);
    expect(dto.mostActiveYear).toBeNull();
  });
});

describe("VideoStatsService in-progress staleness", () => {
  // Two of five episodes ticked: in progress, though stored as PLANNED.
  const SERIES = {
    status: "PLANNED",
    watchedEpisodes: 2,
    user: { locale: "fr" },
    mediaItem: {
      id: "m1",
      title: "Series",
      translations: [{ locale: "fr", title: "Série" }],
      coverUrl: null,
      type: "SERIES",
      status: "Ended",
      episodeCount: 5,
      canonicalSource: "TMDB",
      externalIds: [],
    },
  };

  function make(entries: unknown[], watches: unknown[] = []) {
    const prisma = {
      mediaEntry: { findMany: vi.fn().mockResolvedValue(entries) },
      episodeWatch: { findMany: vi.fn().mockResolvedValue(watches) },
      // Every series has an aired episode left to watch.
      season: {
        findMany: vi.fn(async () =>
          (entries as { mediaItem: { id: string } }[]).map((e) => ({
            mediaItemId: e.mediaItem.id,
          })),
        ),
      },
    };
    return { service: makeServiceWith(prisma), prisma };
  }

  function run(service: VideoStatsService) {
    return (
      service as unknown as {
        fetchInProgressStaleness: (id: string) => Promise<unknown[]>;
      }
    ).fetchInProgressStaleness("user-1");
  }

  it("scopes the watch history to the series still in progress", async () => {
    // The query must not read unrelated EpisodeWatch rows.
    const { service, prisma } = make([SERIES]);

    await run(service);

    expect(prisma.episodeWatch.findMany.mock.calls[0][0].where).toEqual({
      userId: "user-1",
      watchedAt: { not: null },
      episode: { season: { mediaItemId: { in: ["m1"] } } },
    });
  });

  it("does not query the watch history at all with nothing in progress", async () => {
    const { service, prisma } = make([]);

    await run(service);

    expect(prisma.episodeWatch.findMany).not.toHaveBeenCalled();
  });

  it("names a paused series in the member's language", async () => {
    const { service } = make(
      [SERIES],
      [
        {
          watchedAt: new Date(Date.now() - 60 * 86_400_000),
          episode: { season: { mediaItemId: "m1" } },
        },
      ],
    );

    expect(await run(service)).toMatchObject([
      { mediaItem: { title: "Série" } },
    ]);
  });

  it("ignores movies, which have no episodes to be stale on", async () => {
    const movie = {
      ...SERIES,
      mediaItem: { ...SERIES.mediaItem, id: "m2", type: "MOVIE" },
    };
    const { service, prisma } = make([SERIES, movie]);

    await run(service);

    expect(
      prisma.episodeWatch.findMany.mock.calls[0][0].where.episode.season
        .mediaItemId.in,
    ).toEqual(["m1"]);
  });
});
