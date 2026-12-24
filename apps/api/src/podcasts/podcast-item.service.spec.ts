import { Logger } from "@nestjs/common";
import { type Mock, vi } from "vitest";
import type { JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { makeConfig } from "../test-utils/stubs";
import { PodcastItemService } from "./podcast-item.service";
import type { PodcastIndexProvider } from "./providers/podcast-index.provider";
import type { ProviderPodcastDetails } from "./providers/podcast-provider.types";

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
};

const KEYS = { PODCASTINDEX_API_KEY: "key", PODCASTINDEX_API_SECRET: "secret" };

function makeService(
  overrides: {
    ref?: unknown;
    getDetails?: Mock;
    search?: Mock;
    staleItems?: { id: string }[];
    config?: Record<string, string>;
  } = {},
) {
  const podcastItem = {
    create: vi.fn().mockResolvedValue({ id: "created" }),
    update: vi.fn().mockResolvedValue({ id: "updated" }),
    findMany: vi.fn().mockResolvedValue(overrides.staleItems ?? []),
    findUniqueOrThrow: vi.fn(({ where }: { where: { id: string } }) =>
      Promise.resolve({
        id: where.id,
        canonicalSource: "PODCAST_INDEX",
        externalIds: [{ source: "PODCAST_INDEX", externalId: where.id }],
      }),
    ),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
  };
  const prisma = {
    podcastItem,
    podcastExternalId: {
      findUnique: vi.fn().mockResolvedValue(overrides.ref ?? null),
    },
  } as unknown as PrismaService;
  const getDetails = overrides.getDetails ?? vi.fn().mockResolvedValue(details);
  const service = new PodcastItemService(
    prisma,
    { getDetails, search: overrides.search } as unknown as PodcastIndexProvider,
    {
      record: vi.fn((_key: string, fn: () => Promise<unknown>) => fn()),
    } as unknown as JobRunService,
    makeConfig(overrides.config ?? KEYS),
  );
  return { service, podcastItem, getDetails };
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

describe("PodcastItemService.refreshStale", () => {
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
