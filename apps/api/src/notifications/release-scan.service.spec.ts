import { DigestCadence, NotificationType } from "@loomkeep/shared/enums";
import { vi, type Mock } from "vitest";
import type { EventsGateway } from "../events/events.gateway";
import type { JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { allDomainsConfig } from "../test-utils/stubs";
import { NotificationService } from "./notification.service";
import type { PushService } from "./push.service";
import { ReleaseScanService } from "./release-scan.service";

// Runs `fn` straight through without touching the DB, for services under test
// that don't exercise job-recording behaviour themselves.
const jobRunsStub = {
  record: (_key: string, fn: () => Promise<unknown>) => fn(),
} as unknown as JobRunService;

const eventsStub = { emitToUser: vi.fn() } as unknown as EventsGateway;

const pushStub = { sendToUser: vi.fn() } as unknown as PushService;

describe("ReleaseScanService.scanAll", () => {
  const AIRED = new Date();
  const TRACKED_SINCE = new Date(AIRED.getTime() - 30 * 86_400_000);

  const tracking = (userId: string, locale = "en") => ({
    userId,
    mediaItemId: "m1",
    createdAt: TRACKED_SINCE,
    user: { locale },
  });

  function episodeRow(over: Record<string, unknown> = {}) {
    return {
      id: "ep1",
      number: 5,
      title: "Le dénouement",
      translations: [],
      airDate: AIRED,
      season: {
        number: 2,
        mediaItemId: "m1",
        mediaItem: {
          title: "Une série",
          translations: [],
          type: "SERIES",
          canonicalSource: "TMDB",
          externalIds: [{ source: "TMDB", externalId: "42" }],
        },
      },
      ...over,
    };
  }

  function makeService(over: {
    episodes?: unknown[];
    entries?: unknown[];
    existing?: unknown[];
  }) {
    const prisma = {
      episode: {
        findMany: vi.fn().mockResolvedValue(over.episodes ?? [episodeRow()]),
      },
      sagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: {
        findMany: vi
          .fn()
          .mockImplementation(
            (args: { where: { movieReleaseReminderAt?: unknown } }) =>
              Promise.resolve(
                args.where.movieReleaseReminderAt
                  ? []
                  : (over.entries ?? [tracking("u1")]),
              ),
          ),
      },
      notification: {
        findMany: vi.fn().mockResolvedValue(over.existing ?? []),
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    } as unknown as PrismaService;
    const service = new ReleaseScanService(
      prisma,
      jobRunsStub,
      new NotificationService(prisma, jobRunsStub, eventsStub, pushStub),
      {} as never,
      allDomainsConfig(),
    );
    return { service, prisma };
  }

  it("still scans the episodes when another scan fails, then fails the run", async () => {
    const { service, prisma } = makeService({});
    (prisma.gameEntry.findMany as Mock).mockRejectedValue(new Error("locked"));

    await expect(service.scanAll()).rejects.toThrow(/1 release scan/);

    expect(prisma.notification.createMany).toHaveBeenCalledOnce();
  });

  it("starts from the episodes, which do not grow with the user count", async () => {
    // The hourly sweep must not run one joined query per subscribed account.
    const { service, prisma } = makeService({});

    await service.scanAll();

    const where = (prisma.episode.findMany as Mock).mock.calls[0][0].where;
    expect(where.season).toEqual({ number: { gt: 0 } });
    expect(where.airDate.gt).toBeInstanceOf(Date);
    expect(where.airDate.lte).toBeInstanceOf(Date);
  });

  it("stops after one query when nothing aired in the window", async () => {
    const { service, prisma } = makeService({ episodes: [] });

    const created = await service.scanAll();

    expect(created).toBe(0);
    expect(prisma.mediaEntry.findMany).toHaveBeenCalledOnce();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it("applies the digest and domain gates in the entry query", async () => {
    const { service, prisma } = makeService({});

    await service.scanAll();

    const where = (prisma.mediaEntry.findMany as Mock).mock.calls[1][0].where;
    expect(where.status).toEqual({ not: "DROPPED" });
    expect(where.user.enabledDomains).toEqual({ has: "MEDIA" });
    expect(where.user.preferences.OR).toEqual([
      { notifyPush: { not: DigestCadence.DISABLED } },
      { notifyEmail: { not: DigestCadence.DISABLED } },
    ]);
  });

  it("creates one row per tracking user in a single write", async () => {
    const { service, prisma } = makeService({
      entries: [tracking("u1"), tracking("u2")],
    });

    const created = await service.scanAll();

    expect(created).toBe(2);
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
    const rows = (prisma.notification.createMany as Mock).mock.calls[0][0].data;
    expect(rows.map((r: { userId: string }) => r.userId)).toEqual(["u1", "u2"]);
    expect(rows[0]).toMatchObject({
      type: NotificationType.NEW_EPISODE,
      title: "Une série",
      body: "S02E05 · Le dénouement",
      dedupeKey: "episode:ep1",
    });
  });

  it("names the show and the episode in each member's language", async () => {
    const episode = episodeRow({
      title: "Sweet Vitriol",
      translations: [{ locale: "it", title: "Dolce vetriolo" }],
    });
    episode.season.mediaItem = {
      ...episode.season.mediaItem,
      title: "Severance",
      translations: [{ locale: "it", title: "Scissione" }],
    } as never;
    const { service, prisma } = makeService({
      episodes: [episode],
      entries: [tracking("u1", "it"), tracking("u2", "fr")],
    });

    await service.scanAll();

    const rows = (prisma.notification.createMany as Mock).mock.calls[0][0].data;
    expect(rows).toMatchObject([
      { title: "Scissione", body: "S02E05 · Dolce vetriolo" },
      { title: "Severance", body: "S02E05 · Sweet Vitriol" },
    ]);
  });

  it.each([
    { number: 5, title: "Episode title", body: "S02E05 · Episode title" },
    { number: 5, title: null, body: "S02E05" },
    { number: 105, title: "Episode title", body: "S02E105 · Episode title" },
  ])(
    "pads episode codes in notifications: $body",
    async ({ number, title, body }) => {
      const { service, prisma } = makeService({
        episodes: [episodeRow({ number, title })],
      });

      await service.scanAll();

      const rows = (prisma.notification.createMany as Mock).mock.calls[0][0]
        .data;
      expect(rows[0].body).toBe(body);
    },
  );

  it("skips a user already notified without skipping the others", async () => {
    // Dedup is per (user, episode): one user having seen it must not suppress
    // the row for everyone else tracking the same show.
    const { service, prisma } = makeService({
      entries: [tracking("u1"), tracking("u2")],
      existing: [{ userId: "u1", dedupeKey: "episode:ep1" }],
    });

    const created = await service.scanAll();

    expect(created).toBe(1);
    const rows = (prisma.notification.createMany as Mock).mock.calls[0][0].data;
    expect(rows[0].userId).toBe("u2");
  });

  it("never notifies an episode that aired before the user started tracking", async () => {
    const { service, prisma } = makeService({
      entries: [
        {
          userId: "u1",
          mediaItemId: "m1",
          createdAt: new Date(Date.now() + 1000),
          user: { locale: "en" },
        },
      ],
    });

    const created = await service.scanAll();

    expect(created).toBe(0);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });
});

describe("ReleaseScanService.scan", () => {
  const episode = {
    id: "ep1",
    number: 5,
    title: "The One With The Finale",
    translations: [],
    airDate: new Date(),
    season: {
      number: 2,
      mediaItemId: "m1",
      mediaItem: {
        title: "Severance",
        translations: [],
        type: "SERIES",
        canonicalSource: "TMDB",
        externalIds: [{ source: "TMDB", externalId: "42" }],
      },
    },
  };

  function makeService(
    notifyPush: DigestCadence,
    enabledDomains: string[] = ["MEDIA", "BOOKS", "GAMES"],
    notifyEmail: DigestCadence = DigestCadence.DISABLED,
  ) {
    const prisma = {
      mediaEntry: {
        findMany: vi.fn((args: { where: Record<string, unknown> }) =>
          Promise.resolve(
            args.where.movieReleaseReminderAt
              ? []
              : [
                  {
                    userId: "u1",
                    mediaItemId: "m1",
                    createdAt: new Date(0),
                    user: { locale: "en" },
                  },
                ],
          ),
        ),
      },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          enabledDomains,
          preferences: { notifyPush, notifyEmail },
        }),
      },
      episode: { findMany: vi.fn().mockResolvedValue([episode]) },
      notification: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    } as unknown as PrismaService;
    const service = new ReleaseScanService(
      prisma,
      jobRunsStub,
      new NotificationService(prisma, jobRunsStub, eventsStub, pushStub),
      {} as never,
      allDomainsConfig(),
    );
    return { service, prisma };
  }

  it("creates a ledger row per new episode when a channel is enabled", async () => {
    const { service, prisma } = makeService(DigestCadence.DAILY);
    const created = await service.scan("u1");
    expect(created).toBe(1);
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: "u1",
          type: NotificationType.NEW_EPISODE,
          title: "Severance",
          body: "S02E05 · The One With The Finale",
          url: "/app/media/series/42",
          dedupeKey: "episode:ep1",
        }),
      ],
      skipDuplicates: true,
    });
    // Its own shows, its own entry, its own ledger: never anyone else's.
    const episodes = (prisma.episode.findMany as Mock).mock.calls[0][0].where;
    expect(episodes.season.mediaItem.entries.some.userId).toBe("u1");
    const entries = (prisma.mediaEntry.findMany as Mock).mock.lastCall![0];
    expect(entries.where.userId).toBe("u1");
    const ledger = (prisma.notification.findMany as Mock).mock.calls[0][0];
    expect(ledger.where.userId).toBe("u1");
  });

  it("creates no episode notifications when both channels are disabled", async () => {
    const { service, prisma } = makeService(DigestCadence.DISABLED);
    const created = await service.scan("u1");
    expect(created).toBe(0);
    expect(prisma.episode.findMany).not.toHaveBeenCalled();
  });

  it("creates no episode notifications when the MEDIA domain is disabled", async () => {
    const { service, prisma } = makeService(DigestCadence.DAILY, [
      "BOOKS",
      "GAMES",
    ]);
    const created = await service.scan("u1");
    expect(created).toBe(0);
    // Filtered before any episode lookup.
    expect(prisma.episode.findMany).not.toHaveBeenCalled();
  });
});
