import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { ReviewService } from "../reviews/review.service";
import { domainRegistry } from "../test-utils/domain-registry";
import type { DomainGateService } from "../users/domain-gate.service";
import type { AdvancedStatsSource } from "./advanced-stats.source";
import { StatsService } from "./stats.service";

function makeServiceWith(prisma: unknown): StatsService {
  return new StatsService(
    prisma as PrismaService,
    {} as unknown as ReviewService,
    {} as unknown as DomainGateService,
    domainRegistry(prisma as PrismaService),
  );
}

const MUSIC_ENTRY = {
  status: "LISTENED",
  finishedAt: new Date("2026-03-10T20:00:00Z"),
  relistens: [] as { finishedAt: Date }[],
  musicItem: {
    title: "Moon Safari",
    artists: ["Air"],
    trackCount: 10,
    runtimeMin: 40,
    albumType: "Album",
  },
};

function musicService() {
  return makeServiceWith({
    musicEntry: { findMany: vi.fn().mockResolvedValue([MUSIC_ENTRY]) },
  });
}

function fakeSource(overrides: Partial<AdvancedStatsSource>) {
  return overrides as AdvancedStatsSource;
}

describe("StatsService.getMusicStats — listens", () => {
  it("adds nothing for an album of unknown length, and tells ee/ which albums were listened", async () => {
    const music = vi.fn().mockReturnValue(null);
    const service = makeServiceWith({
      musicEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            ...MUSIC_ENTRY,
            musicItem: { ...MUSIC_ENTRY.musicItem, runtimeMin: null },
          },
          {
            ...MUSIC_ENTRY,
            status: "TO_LISTEN",
            finishedAt: null,
            relistens: [{ finishedAt: new Date("2026-01-01T00:00:00Z") }],
          },
        ]),
      },
    });
    service.setAdvancedStatsSource(fakeSource({ music }));

    const dto = await service.getMusicStats("user-1", true);

    expect(dto.listenDurationMin).toBe(0);
    expect(music).toHaveBeenCalledWith({
      entries: [
        expect.objectContaining({ listened: true, relistens: 0 }),
        expect.objectContaining({ listened: false, relistens: 0 }),
      ],
    });
  });

  it("counts every listen of an album: its duration and its month", async () => {
    const service = makeServiceWith({
      musicEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            ...MUSIC_ENTRY,
            relistens: [
              { finishedAt: new Date("2026-03-20T20:00:00Z") },
              { finishedAt: new Date("2026-05-01T08:00:00Z") },
            ],
          },
          // Answered "listened" in the starter deck: no date, no month.
          { ...MUSIC_ENTRY, finishedAt: null },
          { ...MUSIC_ENTRY, status: "TO_LISTEN", finishedAt: null },
        ]),
      },
    });

    const dto = await service.getMusicStats("user-1", false);

    expect(dto.listenDurationMin).toBe(40 * 3 + 40);
    expect(dto.listensByMonth).toEqual([
      { month: "2026-03", count: 2 },
      { month: "2026-05", count: 1 },
    ]);
  });
});

// The advanced fields are computed by ee/stats (LICENSE-EE); the core only
// decides whether to ask for them and what to serve when it can't.
describe("StatsService — advanced statistics", () => {
  it("serves the free fields and empty advanced ones without ee/", async () => {
    const dto = await musicService().getMusicStats("user-1", true);

    expect(dto).toMatchObject({
      listenDurationMin: 40,
      totalTracks: 10,
      distinctArtistsCount: 1,
      topArtists: [],
      releaseTypeSplit: [],
      mostRelistened: [],
      relistenShare: 0,
    });
  });

  it("merges in what ee/ computes for a premium account", async () => {
    const service = musicService();
    const topArtists = [{ label: "Air", count: 1 }];
    service.setAdvancedStatsSource(
      fakeSource({
        music: () => ({
          topArtists,
          releaseTypeSplit: [],
          mostRelistened: [],
          relistenShare: 0,
        }),
      }),
    );

    const dto = await service.getMusicStats("user-1", true);

    expect(dto.topArtists).toEqual(topArtists);
    expect(dto.listenDurationMin).toBe(40);
  });

  it("never asks ee/ for a free account", async () => {
    const service = musicService();
    const music = vi.fn();
    service.setAdvancedStatsSource(fakeSource({ music }));

    const dto = await service.getMusicStats("user-1", false);

    expect(music).not.toHaveBeenCalled();
    expect(dto.topArtists).toEqual([]);
  });

  it("falls back to the empty values when the instance isn't licensed", async () => {
    const service = musicService();
    service.setAdvancedStatsSource(fakeSource({ music: () => null }));

    const dto = await service.getMusicStats("user-1", true);

    expect(dto.releaseTypeSplit).toEqual([]);
  });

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

  it("zeroes the whole social section without ee/", async () => {
    const dto = await makeServiceWith({}).getSocialStats("user-1", true);

    expect(dto.reviewsWritten).toBe(0);
    expect(dto.ratingVsCommunity).toEqual({
      sufficientData: false,
      sampleSize: 0,
    });
  });
});

describe("StatsService in-progress staleness", () => {
  // Two of five episodes ticked: in progress, though stored as PLANNED.
  const SERIES = {
    status: "PLANNED",
    watchedEpisodes: 2,
    mediaItem: {
      id: "m1",
      title: "Série",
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

  function run(service: StatsService) {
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
