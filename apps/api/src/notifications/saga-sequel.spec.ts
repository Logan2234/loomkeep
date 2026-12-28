import { vi } from "vitest";
import { allDomainsConfig } from "../test-utils/stubs";
import { NotificationService } from "./notification.service";
import { ReleaseScanService } from "./release-scan.service";

const DUNE_3 = {
  id: "sm-3",
  sagaKey: "TMDB:726871",
  source: "TMDB",
  sourceId: "1170608",
  type: "MOVIE",
  title: "Dune: Part Three",
  isAdult: false,
  saga: { title: "Dune Collection" },
};

const WITCHER_4 = {
  id: "gsm-4",
  sagaKey: "IGDB:117",
  sourceId: "194662",
  title: "The Witcher IV",
  isAdult: false,
  saga: { title: "The Witcher" },
};

function makeService({
  announced = [DUNE_3] as unknown[],
  recipients = [] as unknown[],
  announcedGames = [] as unknown[],
  gameRecipients = [] as unknown[],
} = {}) {
  const prisma = {
    sagaMember: {
      findMany: vi.fn().mockResolvedValue(announced),
      update: vi.fn().mockResolvedValue({}),
    },
    mediaEntry: {
      findMany: vi.fn((args: { where: Record<string, unknown> }) =>
        Promise.resolve(args.where.finishedAt ? recipients : []),
      ),
    },
    episode: { findMany: vi.fn().mockResolvedValue([]) },
    musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
    podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
    gameEntry: {
      findMany: vi.fn((args: { where: Record<string, unknown> }) =>
        Promise.resolve(args.where.finishedAt ? gameRecipients : []),
      ),
    },
    gameSagaMember: {
      findMany: vi.fn().mockResolvedValue(announcedGames),
      update: vi.fn().mockResolvedValue({}),
    },
    notification: {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      createManyAndReturn: vi.fn().mockResolvedValue([{ id: "n1" }]),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        locale: "fr",
        preferences: { alertPrefs: {} },
        suspendedUntil: null,
      }),
    },
  };
  const push = { sendToUser: vi.fn().mockResolvedValue(undefined) };
  const mail = { send: vi.fn().mockResolvedValue(undefined) };
  const service = new ReleaseScanService(
    prisma as never,
    { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
    new NotificationService(
      prisma as never,
      { record: (_key: string, fn: () => Promise<unknown>) => fn() } as never,
      { emitToUser: vi.fn() } as never,
      push as never,
    ),
    mail as never,
    allDomainsConfig(),
  );
  return { service, prisma, push, mail };
}

const fan = (id: string, alertPrefs: object = {}) => ({
  user: {
    id,
    email: `${id}@example.com`,
    locale: "fr",
    preferences: { alertPrefs },
    suspendedUntil: null,
  },
});

describe("ReleaseScanService · sequel announcements", () => {
  it("rings and pushes everyone who finished part of the saga, once", async () => {
    const { service, prisma, push, mail } = makeService({
      recipients: [fan("u1")],
    });

    await service.scanAll();

    expect(prisma.notification.createManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: "u1",
            type: "SAGA_SEQUEL_ANNOUNCED",
            title: "Dune: Part Three",
            url: "/app/media/movie/1170608",
            dedupeKey: "saga-sequel:TMDB:726871:1170608",
          }),
        ],
      }),
    );
    expect(push.sendToUser).toHaveBeenCalledOnce();
    // Email is off by default for this alert.
    expect(mail.send).not.toHaveBeenCalled();
    expect(prisma.sagaMember.update).toHaveBeenCalledWith({
      where: { id: "sm-3" },
      data: { notifiedAt: expect.any(Date) },
    });
  });

  it("names the film and its saga in each finisher's language", async () => {
    const { service, mail } = makeService({
      announced: [
        {
          ...DUNE_3,
          saga: {
            title: "Dune Collection",
            translations: [
              {
                locale: "fr",
                title: "Dune - Saga",
                memberTitles: { "1170608": "Dune : Troisième partie" },
              },
            ],
          },
        },
      ],
      recipients: [fan("u1", { SAGA_SEQUEL_ANNOUNCED: { email: true } })],
    });

    await service.scanAll();

    expect(mail.send.mock.calls[0].slice(2, 4)).toEqual([
      "Dune : Troisième partie",
      "Dune - Saga",
    ]);
  });

  it("emails those who switched the email on", async () => {
    const { service, mail } = makeService({
      recipients: [fan("u1", { SAGA_SEQUEL_ANNOUNCED: { email: true } })],
    });

    await service.scanAll();

    expect(mail.send).toHaveBeenCalledWith(
      "sagaSequel",
      expect.objectContaining({ id: "u1" }),
      "Dune: Part Three",
      "Dune Collection",
      "/app/media/movie/1170608",
      null,
    );
  });

  it("doesn't email again someone the announcement already reached (a retried scan)", async () => {
    const { service, prisma, mail } = makeService({
      recipients: [fan("u1", { SAGA_SEQUEL_ANNOUNCED: { email: true } })],
    });
    // The row already exists: a previous run notified u1, then failed
    // before recording notifiedAt.
    prisma.notification.createManyAndReturn.mockResolvedValue([]);

    await service.scanAll();

    expect(mail.send).not.toHaveBeenCalled();
  });

  it("only asks for finishers who don't already track the new work", async () => {
    const { service, prisma } = makeService();

    await service.scanAll();

    const query = prisma.mediaEntry.findMany.mock.calls
      .map(([args]) => args.where)
      .find((where) => where.finishedAt);
    expect(query).toMatchObject({
      finishedAt: { not: null },
      mediaItem: { sagaKey: "TMDB:726871" },
      user: {
        entries: {
          none: {
            mediaItem: {
              externalIds: {
                some: { source: "TMDB", type: "MOVIE", externalId: "1170608" },
              },
            },
          },
        },
      },
    });
  });

  it("tells the players who finished a game of the series of a newly announced one", async () => {
    const { service, prisma, push } = makeService({
      announced: [],
      announcedGames: [WITCHER_4],
      gameRecipients: [fan("u2")],
    });

    await service.scanAll();

    expect(prisma.notification.createManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: "u2",
            type: "SAGA_SEQUEL_ANNOUNCED",
            title: "The Witcher IV",
            url: "/app/games/194662",
            dedupeKey: "saga-sequel:IGDB:117:194662",
          }),
        ],
      }),
    );
    expect(push.sendToUser).toHaveBeenCalledOnce();
    expect(prisma.gameSagaMember.update).toHaveBeenCalledWith({
      where: { id: "gsm-4" },
      data: { notifiedAt: expect.any(Date) },
    });
    const query = prisma.gameEntry.findMany.mock.calls
      .map(([args]) => args.where)
      .find((where) => where.finishedAt);
    expect(query).toMatchObject({
      gameItem: { sagaKey: "IGDB:117" },
      user: {
        enabledDomains: { has: "GAMES" },
        gameEntries: {
          none: {
            gameItem: {
              externalIds: { some: { source: "IGDB", externalId: "194662" } },
            },
          },
        },
      },
    });
  });
});
