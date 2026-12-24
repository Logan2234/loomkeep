import { vi } from "vitest";
import { allDomainsConfig } from "../test-utils/stubs";
import { NotificationService } from "./notification.service";
import { ReleaseScanService } from "./release-scan.service";

const today = new Date().toISOString().slice(0, 10);

const tracked = (
  releaseDatePrecision: string,
  releaseReminderAt = new Date("2026-01-01T00:00:00.000Z"),
) => ({
  userId: "u1",
  musicItemId: "m1",
  releaseReminderAt,
  user: { locale: "fr" },
  musicItem: {
    title: "Discovery",
    artists: ["Daft Punk"],
    canonicalSource: "MUSICBRAINZ",
    externalIds: [{ source: "MUSICBRAINZ", externalId: "mbid-1" }],
    releaseDate: new Date(`${today}T00:00:00.000Z`),
    releaseDatePrecision,
  },
});

function makeService(albums: unknown[]) {
  const prisma = {
    mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
    musicEntry: { findMany: vi.fn().mockResolvedValue(albums) },
    podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
    gameSagaMember: { findMany: vi.fn().mockResolvedValue([]) },
    sagaMember: { findMany: vi.fn().mockResolvedValue([]) },
    episode: { findMany: vi.fn().mockResolvedValue([]) },
    notification: {
      createMany: vi.fn(({ data }: { data: unknown[] }) =>
        Promise.resolve({ count: data.length }),
      ),
    },
  };
  const service = new ReleaseScanService(
    prisma as never,
    { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
    new NotificationService(
      prisma as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      { emitToUser: vi.fn() } as never,
      { sendToUser: vi.fn() } as never,
    ),
    {} as never,
    allDomainsConfig(),
  );
  return { service, prisma };
}

describe("ReleaseScanService · album releases (MUS-34)", () => {
  it("tells the listeners who asked, on the release day", async () => {
    const { service, prisma } = makeService([tracked("DAY")]);

    await service.scanAll();

    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: "u1",
          type: "NEW_ALBUM",
          title: "Discovery",
          body: "Nouvelle sortie de Daft Punk",
          url: "/app/music/mbid-1",
          dedupeKey: "album:m1",
        }),
      ],
      skipDuplicates: true,
    });
    expect(prisma.musicEntry.findMany.mock.calls[0][0].where).toMatchObject({
      releaseReminderAt: { not: null },
      user: { enabledDomains: { has: "MUSIC" } },
    });
  });

  it("tells them on the 1st for an album dated to a month", async () => {
    const { service, prisma } = makeService([tracked("MONTH")]);

    await service.scanAll();

    expect(prisma.notification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            body: "Daft Punk · sortie prévue ce mois-ci",
          }),
        ],
      }),
    );
  });

  it("stays quiet for a release dated before the reminder was set", async () => {
    const { service, prisma } = makeService([
      tracked("DAY", new Date("2999-01-01T00:00:00.000Z")),
    ]);

    await service.scanAll();

    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });
});
