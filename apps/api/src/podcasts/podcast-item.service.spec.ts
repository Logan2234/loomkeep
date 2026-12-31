import { Logger } from "@nestjs/common";
import { type Mock, vi } from "vitest";
import type { JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { makeConfig } from "../test-utils/stubs";
import { PodcastItemService } from "./podcast-item.service";
import type { PodcastIndexProvider } from "./providers/podcast-index.provider";
import type {
  ProviderPodcastDetails,
  ProviderPodcastEpisode,
} from "./providers/podcast-provider.types";

const details: ProviderPodcastDetails = {
  summary: {
    source: "PODCAST_INDEX",
    sourceId: "guid-1",
    title: "Radiolab",
    author: "WNYC Studios",
    coverUrl: null,
  },
  externalIds: [{ source: "PODCAST_INDEX", externalId: "guid-1" }],
  overview: null,
  genres: [],
  language: "en",
  siteUrl: null,
  latestEpisodeAt: null,
  serial: false,
};

const episode = (
  guid: string,
  publishedAt = "2026-12-01",
): ProviderPodcastEpisode => ({
  guid,
  title: `Episode ${guid}`,
  type: "FULL",
  publishedAt: new Date(publishedAt),
  durationSec: null,
  season: null,
  number: null,
  overview: null,
  url: null,
});

/** What the source answers. */
const read = (episodes: ProviderPodcastEpisode[], complete = true) => ({
  episodes,
  complete,
});

const KEYS = { PODCASTINDEX_API_KEY: "key", PODCASTINDEX_API_SECRET: "secret" };

function makeService(
  overrides: {
    ref?: unknown;
    getDetails?: Mock;
    search?: Mock;
    getShowOfFeed?: Mock;
    staleItems?: unknown[];
    getEpisodes?: Mock;
    storedEpisodes?: unknown[];
    stored?: unknown;
    newestStored?: unknown[];
    newestEpisodeDates?: Mock;
    config?: Record<string, string>;
  } = {},
) {
  const podcastItem = {
    create: vi.fn().mockResolvedValue({ id: "created" }),
    update: vi.fn().mockResolvedValue({ id: "updated" }),
    findMany: vi.fn().mockResolvedValue(overrides.staleItems ?? []),
    findFirst: vi.fn().mockResolvedValue(overrides.stored ?? null),
    findUniqueOrThrow: vi.fn(({ where }: { where: { id: string } }) =>
      Promise.resolve({
        id: where.id,
        canonicalSource: "PODCAST_INDEX",
        externalIds: [{ source: "PODCAST_INDEX", externalId: where.id }],
      }),
    ),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
  };
  const podcastEpisode = {
    findMany: vi.fn().mockResolvedValue(overrides.storedEpisodes ?? []),
    createMany: vi.fn(({ data }: { data: unknown[] }) =>
      Promise.resolve({ count: data.length }),
    ),
    groupBy: vi.fn().mockResolvedValue(overrides.newestStored ?? []),
    update: vi.fn(),
    deleteMany: vi.fn(),
  };
  const getEpisodes =
    overrides.getEpisodes ?? vi.fn().mockResolvedValue(read([]));
  const prisma = {
    podcastItem,
    podcastEpisode,
    podcastExternalId: {
      findUnique: vi.fn().mockResolvedValue(overrides.ref ?? null),
    },
  } as unknown as PrismaService;
  const getDetails = overrides.getDetails ?? vi.fn().mockResolvedValue(details);
  const service = new PodcastItemService(
    prisma,
    {
      getDetails,
      getEpisodes,
      newestEpisodeDates: overrides.newestEpisodeDates,
      search: overrides.search,
      trendingFeedIds: vi.fn().mockResolvedValue([1, 2, 3]),
      getShowOfFeed: overrides.getShowOfFeed,
    } as unknown as PodcastIndexProvider,
    {
      record: vi.fn((_key: string, fn: () => Promise<unknown>) => fn()),
    } as unknown as JobRunService,
    makeConfig(overrides.config ?? KEYS),
  );
  return { service, podcastItem, podcastEpisode, getDetails, getEpisodes };
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe("PodcastItemService.search", () => {
  it("lets an outage through, then asks again and remembers the answer", async () => {
    const search = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue([details.summary]);
    const { service } = makeService({ search });

    await expect(service.search("radiolab")).rejects.toThrow("down");
    await service.search("Radiolab ");
    await expect(service.search("radiolab")).resolves.toEqual([
      details.summary,
    ]);
    expect(search).toHaveBeenCalledTimes(2);
  });
});

describe("PodcastItemService.trending", () => {
  it("leaves out a show that fails, and reads each page once a day", async () => {
    const getShowOfFeed = vi.fn(async (id: number) => {
      if (id === 1) throw new Error("gone");
      return { ...details.summary, sourceId: `guid-${id}` };
    });
    const { service } = makeService({ getShowOfFeed });

    const page = await service.trending("fr", 0, 2);
    await service.trending("fr", 0, 2);

    expect(page.map((show) => show.sourceId)).toEqual(["guid-2"]);
    expect(getShowOfFeed).toHaveBeenCalledTimes(2);
    await expect(service.trending("fr", 1, 2)).resolves.toHaveLength(1);
    await expect(service.trending("fr", 2, 2)).resolves.toEqual([]);
  });

  it("lets an outage through, and asks again after it", async () => {
    const getShowOfFeed = vi.fn().mockRejectedValue(new Error("down"));
    const { service } = makeService({ getShowOfFeed });

    await expect(service.trending("en", 0, 2)).rejects.toThrow("down");
    getShowOfFeed.mockResolvedValue(details.summary);
    await expect(service.trending("en", 0, 2)).resolves.toHaveLength(2);
  });
});

describe("PodcastItemService.upsertFromSource", () => {
  const cached = (lastSyncedAt: Date) => ({
    podcastItemId: "cached",
    podcastItem: { id: "cached", lastSyncedAt },
  });

  it("leaves Podcast Index alone while the stored copy is fresh", async () => {
    const { service, getDetails } = makeService({ ref: cached(new Date()) });

    await expect(
      service.upsertFromSource("PODCAST_INDEX", "guid-1"),
    ).resolves.toMatchObject({ id: "cached" });
    expect(getDetails).not.toHaveBeenCalled();
  });

  it("serves the stale copy during an outage, and fails without one", async () => {
    const getDetails = vi.fn().mockRejectedValue(new Error("down"));

    await expect(
      makeService({
        ref: cached(new Date(0)),
        getDetails,
      }).service.upsertFromSource("PODCAST_INDEX", "guid-1"),
    ).resolves.toMatchObject({ id: "cached" });
    await expect(
      makeService({ getDetails }).service.upsertFromSource(
        "PODCAST_INDEX",
        "guid-1",
      ),
    ).rejects.toThrow("down");
  });
});

describe("PodcastItemService.withEpisodes", () => {
  const HOUR = 3_600_000;
  const stored = (over: object = {}) => ({
    id: "item",
    episodesSyncedAt: new Date(0),
    lastSyncedAt: new Date(Date.now() - 48 * HOUR),
    syncFailedAt: null,
    _count: { entries: 0 },
    ...over,
  });

  it.each([
    ["is fresh", { lastSyncedAt: new Date() }],
    ["is the jobs' to keep, someone following it", { _count: { entries: 1 } }],
  ])("leaves the source alone while the stored copy %s", async (_, over) => {
    const { service, getDetails, getEpisodes } = makeService({
      stored: stored(over),
    });

    await service.withEpisodes("PODCAST_INDEX", "guid");
    expect(getDetails).not.toHaveBeenCalled();
    expect(getEpisodes).not.toHaveBeenCalled();
  });

  it("serves the stale copy during an outage, without asking again at each view", async () => {
    const getEpisodes = vi.fn().mockRejectedValue(new Error("down"));
    const { service, podcastItem } = makeService({
      stored: stored(),
      getEpisodes,
    });

    await expect(
      service.withEpisodes("PODCAST_INDEX", "guid"),
    ).resolves.toMatchObject({ id: "item" });
    // Its failure alone is written: it isn't fresh.
    expect(podcastItem.update.mock.calls).toEqual([
      [{ where: { id: "item" }, data: { syncFailedAt: expect.any(Date) } }],
    ]);

    getEpisodes.mockClear();
    const after = makeService({
      stored: stored({ syncFailedAt: new Date(Date.now() - 0.5 * HOUR) }),
      getEpisodes,
    });
    await after.service.withEpisodes("PODCAST_INDEX", "guid");
    expect(getEpisodes).not.toHaveBeenCalled();
  });
});

describe("PodcastItemService.refreshStale", () => {
  it("reads a show again once a week", async () => {
    const { service, podcastItem } = makeService();

    await service.refreshStale();
    const { lastSyncedAt } = podcastItem.findMany.mock.calls[0][0].where;
    expect((Date.now() - lastSyncedAt.lt.getTime()) / 86_400_000).toBeCloseTo(
      7,
    );
  });

  it("goes on past a show that fails, and sets it aside", async () => {
    const getDetails = vi.fn((id: string) =>
      id === "gone"
        ? Promise.reject(new Error("not found"))
        : Promise.resolve(details),
    );
    const { service, podcastItem } = makeService({
      staleItems: [{ id: "gone" }, { id: "alive" }],
      getDetails,
    });

    await expect(service.refreshStale()).resolves.toBe(1);
    expect(getDetails).toHaveBeenCalledWith("alive");
    expect(podcastItem.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["gone"] } },
      data: { syncFailedAt: expect.any(Date) },
    });
  });

  it("fails the run when every show does", async () => {
    const { service } = makeService({
      staleItems: [{ id: "a" }],
      getDetails: vi.fn().mockRejectedValue(new Error("down")),
    });

    await expect(service.refreshStale()).rejects.toThrow(
      "Every podcast refresh failed",
    );
  });

  it("does nothing on an instance without the key", async () => {
    const { service, podcastItem } = makeService({ config: {} });

    await expect(service.refreshStale()).resolves.toBe(0);
    expect(podcastItem.findMany).not.toHaveBeenCalled();
  });
});

describe("PodcastItemService.checkNewEpisodes", () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  const show = (id: string) => ({
    id,
    episodesSyncedAt: hoursAgo(30),
    lastSyncedAt: hoursAgo(30),
    syncFailedAt: null as Date | null,
    canonicalSource: "PODCAST_INDEX",
    externalIds: [{ source: "PODCAST_INDEX", externalId: `guid-${id}` }],
  });
  const stored = (id: string, publishedAt: Date) => ({
    podcastItemId: id,
    _max: { publishedAt },
  });

  it("reads only the shows with an episode out since the last one stored", async () => {
    const dates = new Map([
      ["guid-news", hoursAgo(1)],
      ["guid-quiet", hoursAgo(50)],
      // Announced, not out.
      ["guid-ahead", hoursAgo(-5)],
    ]);
    const { service, getEpisodes, podcastItem } = makeService({
      staleItems: ["news", "quiet", "ahead"].map(show),
      newestStored: ["news", "quiet", "ahead"].map((id) =>
        stored(id, hoursAgo(50)),
      ),
      newestEpisodeDates: vi.fn().mockResolvedValue(dates),
      getEpisodes: vi.fn().mockResolvedValue(read([episode("new")])),
    });

    await expect(service.checkNewEpisodes()).resolves.toBe(1);
    expect(getEpisodes.mock.calls.map(([guid]) => guid)).toEqual(["guid-news"]);
    expect(podcastItem.update).toHaveBeenCalledWith({
      where: { id: "news" },
      data: { latestEpisodeAt: dates.get("guid-news") },
    });
  });

  it("asks for a few shows at a time, and goes on past a call that fails", async () => {
    const newestEpisodeDates = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockImplementation(
        async (guids: string[]) =>
          new Map(guids.map((guid) => [guid, hoursAgo(1)])),
      );
    const { service, getEpisodes } = makeService({
      staleItems: Array.from({ length: 21 }, (_, i) => show(String(i))),
      newestEpisodeDates,
      getEpisodes: vi.fn().mockResolvedValue(read([episode("new")])),
    });

    await expect(service.checkNewEpisodes()).resolves.toBe(1);
    expect(newestEpisodeDates.mock.calls.map(([g]) => g.length)).toEqual([
      20, 1,
    ]);
    expect(getEpisodes).toHaveBeenCalledOnce();
  });

  it("reads itself, once a day, a show the index says nothing of", async () => {
    const { service, getDetails, podcastItem } = makeService({
      staleItems: [
        show("silent"),
        { ...show("read-today"), lastSyncedAt: hoursAgo(5) },
        { ...show("failed-today"), syncFailedAt: hoursAgo(5) },
      ],
      newestEpisodeDates: vi.fn().mockResolvedValue(new Map()),
      getDetails: vi.fn().mockRejectedValue(new Error("gone")),
    });

    await expect(service.checkNewEpisodes()).resolves.toBe(0);
    expect(getDetails.mock.calls).toEqual([["silent"]]);
    expect(podcastItem.update).toHaveBeenCalledWith({
      where: { id: "silent" },
      data: { syncFailedAt: expect.any(Date) },
    });
  });

  it("fails the run when no call answers", async () => {
    const { service } = makeService({
      staleItems: [show("a")],
      newestEpisodeDates: vi.fn().mockRejectedValue(new Error("down")),
    });

    await expect(service.checkNewEpisodes()).rejects.toThrow("down");
  });
});

describe("PodcastItemService.syncEpisodes", () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

  it("reads every episode at first, and drops the ones withdrawn unheard", async () => {
    const { service, podcastItem, podcastEpisode, getEpisodes } = makeService({
      getEpisodes: vi
        .fn()
        .mockResolvedValue(read([episode("b"), episode("a")])),
      storedEpisodes: [{ id: "row-a", ...episode("a") }],
    });

    await service.syncEpisodes({ id: "item", episodesSyncedAt: null }, "guid");

    expect(getEpisodes).toHaveBeenCalledWith("guid", {});
    expect(podcastEpisode.createMany.mock.calls[0][0].data).toEqual([
      { podcastItemId: "item", ...episode("b") },
    ]);
    // Unchanged: nothing to write.
    expect(podcastEpisode.update).not.toHaveBeenCalled();
    expect(podcastEpisode.deleteMany).toHaveBeenCalledWith({
      where: {
        podcastItemId: "item",
        guid: { notIn: ["b", "a"] },
        publishedAt: undefined,
        listens: { none: {} },
        favorites: { none: {} },
      },
    });
    expect(podcastItem.update).toHaveBeenCalledWith({
      where: { id: "item" },
      data: { episodesSyncedAt: expect.any(Date), hasOlderEpisodes: false },
    });
  });

  it("keeps the episodes past the source's limit, only out of its reach", async () => {
    const all = Array.from({ length: 1000 }, (_, i) =>
      episode(String(i), new Date(Date.UTC(2026, 0, 1000 - i)).toISOString()),
    );
    const { service, podcastItem, podcastEpisode } = makeService({
      getEpisodes: vi.fn().mockResolvedValue(read(all, false)),
    });

    await service.syncEpisodes({ id: "item", episodesSyncedAt: null }, "guid");

    expect(podcastEpisode.deleteMany.mock.calls[0][0].where).toMatchObject({
      publishedAt: { gt: all[999].publishedAt },
    });
    expect(podcastItem.update.mock.calls[0][0].data.hasOlderEpisodes).toBe(
      true,
    );
  });

  it("asks only for the recent ones in between, and withdraws nothing", async () => {
    const { service, podcastItem, podcastEpisode, getEpisodes } = makeService({
      getEpisodes: vi
        .fn()
        .mockResolvedValue(read([{ ...episode("a"), title: "Renamed" }])),
      storedEpisodes: [{ id: "row-a", ...episode("a") }],
    });

    await service.syncEpisodes(
      { id: "item", episodesSyncedAt: daysAgo(2) },
      "guid",
    );

    expect(getEpisodes).toHaveBeenCalledWith("guid", {
      since: expect.any(Date),
    });
    expect(podcastEpisode.update.mock.calls[0][0]).toMatchObject({
      where: { id: "row-a" },
      data: { title: "Renamed" },
    });
    expect(podcastEpisode.deleteMany).not.toHaveBeenCalled();
    expect(podcastItem.update).not.toHaveBeenCalled();
  });

  it("deletes nothing when the source suddenly answers no episode", async () => {
    const { service, podcastEpisode } = makeService();

    await service.syncEpisodes(
      { id: "item", episodesSyncedAt: daysAgo(8) },
      "guid",
    );

    expect(podcastEpisode.deleteMany).not.toHaveBeenCalled();
  });
});
