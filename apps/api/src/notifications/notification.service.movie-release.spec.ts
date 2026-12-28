import { vi } from "vitest";
import { allDomainsConfig, makeConfig } from "../test-utils/stubs";
import { NotificationService } from "./notification.service";
import { ReleaseScanService } from "./release-scan.service";

describe("movie release reminders", () => {
  afterEach(() => vi.useRealTimers());
  it("waits for local cinema, uses the selected region, and deduplicates later scans", async () => {
    vi.useFakeTimers().setSystemTime(new Date("2026-10-03T12:00:00Z"));
    const dates = [
      { country: "US", date: "2026-10-02", type: 3 },
      { country: "FR", date: "2026-10-02", type: 4 },
      { country: "FR", date: "2026-10-04", type: 3 },
    ];
    const rows = [
      {
        userId: "u1",
        mediaItemId: "m1",
        movieReleaseReminderAt: new Date("2026-10-01"),
        movieReleaseRegion: "FR",
        user: { watchRegion: null, locale: "fr" },
        mediaItem: {
          id: "m1",
          type: "MOVIE",
          status: "Released",
          title: "Future movie",
          translations: [{ locale: "fr", title: "Film à venir" }],
          canonicalSource: "TMDB",
          externalIds: [{ source: "TMDB", externalId: "1" }],
          movieReleaseDates: dates,
        },
      },
    ];
    const seen = new Set<string>();
    const createMany = vi.fn(
      async ({ data }: { data: { dedupeKey: string }[] }) => {
        const fresh = data.filter((r) => !seen.has(r.dedupeKey));
        fresh.forEach((r) => seen.add(r.dedupeKey));
        return { count: fresh.length };
      },
    );
    const prisma = {
      mediaEntry: { findMany: vi.fn().mockResolvedValue(rows) },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      sagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      notification: { createMany },
    };
    const service = new ReleaseScanService(
      prisma as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      new NotificationService(
        prisma as never,
        { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
        {} as never,
        {} as never,
      ),
      {} as never,
      allDomainsConfig(),
    );
    expect(await service.scanAll()).toBe(0);
    vi.setSystemTime(new Date("2026-10-04T12:00:00Z"));
    expect(await service.scanAll()).toBe(1);
    expect(createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: [
          expect.objectContaining({
            type: "NEW_MOVIE",
            title: "Film à venir",
            url: "/app/media/movie/1",
            data: expect.objectContaining({
              region: "FR",
              releaseType: "cinema",
            }),
          }),
        ],
      }),
    );
    expect(await service.scanAll()).toBe(0);
  });
  it("keeps a reminder pending when its local release is unknown", async () => {
    const createMany = vi.fn();
    const prisma = {
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: "u1",
            movieReleaseReminderAt: new Date(),
            user: { watchRegion: "FR" },
            mediaItem: {
              type: "MOVIE",
              status: "Planned",
              movieReleaseDates: [
                { country: "US", date: "2099-01-01", type: 3 },
              ],
            },
          },
        ]),
      },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      sagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      notification: { createMany },
    };
    const service = new ReleaseScanService(
      prisma as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      new NotificationService(
        prisma as never,
        { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
        {} as never,
        {} as never,
      ),
      {} as never,
      allDomainsConfig(),
    );
    expect(await service.scanAll()).toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });
  it("sends no film or episode alert once the instance stops offering films and series", async () => {
    const prisma = {
      mediaEntry: { findMany: vi.fn() },
      episode: { findMany: vi.fn() },
      sagaMember: { findMany: vi.fn() },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      notification: { createMany: vi.fn() },
    };
    const service = new ReleaseScanService(
      prisma as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      new NotificationService(
        prisma as never,
        { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
        {} as never,
        {} as never,
      ),
      {} as never,
      makeConfig({
        TMDB_API_TOKEN: "token",
        TWITCH_CLIENT_ID: "id",
        TWITCH_CLIENT_SECRET: "secret",
        MEDIA_DOMAIN_ENABLED: "false",
      }),
    );
    expect(await service.scanAll()).toBe(0);
    expect(prisma.mediaEntry.findMany).not.toHaveBeenCalled();
    expect(prisma.episode.findMany).not.toHaveBeenCalled();
    expect(prisma.gameEntry.findMany).toHaveBeenCalled();
  });
});
