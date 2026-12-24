import { vi } from "vitest";
import { allDomainsConfig } from "../test-utils/stubs";
import { foldPodcastEpisodes } from "./notification-digest.service";
import type { NotificationService } from "./notification.service";
import { ReleaseScanService } from "./release-scan.service";

const HOUR = 3_600_000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);

describe("ReleaseScanService · podcast episodes", () => {
  it("tells of the episodes out since the bell was turned on, no earlier one", async () => {
    const createMany = vi.fn(({ data }: { data: unknown[] }) =>
      Promise.resolve({ count: data.length }),
    );
    const none = { findMany: vi.fn().mockResolvedValue([]) };
    const podcastEntry = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: "u1",
          podcastItemId: "p1",
          episodeAlertsAt: hoursAgo(10),
          podcastItem: {
            title: "Radiolab",
            canonicalSource: "PODCAST_INDEX",
            externalIds: [{ source: "PODCAST_INDEX", externalId: "guid-1" }],
            episodes: [
              { id: "old", title: "Old", publishedAt: hoursAgo(20) },
              { id: "new", title: "New", publishedAt: hoursAgo(2) },
            ],
          },
        },
      ]),
    };
    const service = new ReleaseScanService(
      {
        mediaEntry: none,
        gameEntry: none,
        musicEntry: none,
        podcastEntry,
        gameSagaMember: none,
        sagaMember: none,
        episode: none,
        notification: { createMany },
      } as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      {} as NotificationService,
      {} as never,
      allDomainsConfig(),
    );

    await expect(service.scanAll()).resolves.toBe(1);

    expect(createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        userId: "u1",
        type: "NEW_PODCAST_EPISODE",
        title: "Radiolab",
        body: "New",
        url: "/app/podcasts/guid-1",
        dedupeKey: "podcast:new",
      }),
    ]);
    expect(podcastEntry.findMany.mock.calls[0][0].where).toMatchObject({
      episodeAlertsAt: { not: null },
      user: { enabledDomains: { has: "PODCASTS" } },
    });
  });
});

describe("foldPodcastEpisodes", () => {
  const row = (title: string, body: string, podcastItemId?: string) => ({
    title,
    body,
    data: podcastItemId ? { podcastItemId } : {},
  });

  it("gives a podcast one line, and leaves the other releases theirs", () => {
    expect(
      foldPodcastEpisodes(
        [
          row("Daily", "Monday", "p1"),
          row("Severance", "S2E5"),
          row("Severance", "S2E6"),
          row("Daily", "Tuesday", "p1"),
          row("Weekly", "The one", "p2"),
        ],
        (count) => `${count} new episodes`,
      ).map(({ title, body }) => [title, body]),
    ).toEqual([
      ["Daily", "2 new episodes"],
      ["Severance", "S2E5"],
      ["Severance", "S2E6"],
      ["Weekly", "The one"],
    ]);
  });
});
