import { ErrorCode } from "@loomkeep/shared/catalog";
import { GameSource } from "@loomkeep/shared/enums";
import { ConfigService } from "@nestjs/config";
import { vi, type Mock } from "vitest";
import { GameItemService } from "../../../games/game-item.service";
import type { ProviderGameDetails } from "../../../games/providers/game-provider.types";
import { IgdbProvider } from "../../../games/providers/igdb.provider";
import { PrismaService } from "../../../prisma/prisma.service";
import type { QuotaTrackerService } from "../../../quota/quota-tracker.service";
import { mockFetchByUrl } from "../../../test-utils/mock-fetch";
import { AgeGateService } from "../../../users/age-gate.service";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import { ImportJobService } from "../../import-job.service";
import { ImportRunService } from "../../import-run.service";
import { SteamImportSource } from "./steam.source";

const originalFetch = global.fetch;

function detail(id: string, adult = false): ProviderGameDetails {
  return {
    summary: {
      source: GameSource.IGDB,
      sourceId: id,
      title: `Game ${id}`,
      year: 2020,
      coverUrl: `cover-${id}`,
      isAdult: adult,
    },
    overview: null,
    backdropUrl: null,
    screenshots: [],
    genres: [],
    platforms: [],
    releaseDate: null,
    releaseDatePrecision: null,
    website: null,
    stores: [],
    languages: [],
    similarGames: [],
    developers: [],
    publishers: [],
    developerRefs: [],
    publisherRefs: [],
    gameModes: [],
    playerPerspectives: [],
    addons: [],
    otherVersions: [],
    franchises: [],
    ratings: [],
    externalIds: [{ source: GameSource.IGDB, externalId: id }],
    storyline: null,
    trailerVideoId: null,
    ageRatingImageUrls: [],
    multiplayerModes: [],
    timeToBeat: null,
  };
}

interface Mocks {
  igdb: { matchSteamAppIds: Mock; getDetailsByIds: Mock };
  gameItemService: { persistDetails: Mock };
  ageGate: { allowsAdultContent: Mock };
  prisma: {
    gameExternalId: { findMany: Mock };
    gameEntry: {
      findMany: Mock;
      upsert: Mock;
      deleteMany: Mock;
    };
  };
}

function build(over: Partial<Mocks> = {}): {
  service: ImportJobService;
  mocks: Mocks;
} {
  const mocks: Mocks = {
    igdb: {
      matchSteamAppIds: vi.fn().mockResolvedValue(new Map()),
      getDetailsByIds: vi.fn().mockResolvedValue([]),
      ...over.igdb,
    },
    gameItemService: { persistDetails: vi.fn(), ...over.gameItemService },
    ageGate: {
      allowsAdultContent: vi.fn().mockResolvedValue(false),
      ...over.ageGate,
    },
    prisma: {
      gameExternalId: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn(),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      ...over.prisma,
    },
  };
  const prismaExtras = {
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: "test@example.com" }),
    },
    importRun: { create: vi.fn(), upsert: vi.fn() },
    importAnalysisCounter: {
      upsert: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const config = { getOrThrow: vi.fn().mockReturnValue("steam-key") };
  const quota = { record: vi.fn() };
  const source = new SteamImportSource(
    config as unknown as ConfigService,
    mocks.prisma as unknown as PrismaService,
    mocks.igdb as unknown as IgdbProvider,
    mocks.gameItemService as unknown as GameItemService,
    mocks.ageGate as unknown as AgeGateService,
    quota as unknown as QuotaTrackerService,
  );
  const service = new ImportJobService(
    [source],
    { ...mocks.prisma, ...prismaExtras } as unknown as PrismaService,
    {} as never,
    {
      emitToUser: vi.fn(),
      isOnline: vi.fn().mockResolvedValue(true),
    } as never,
    { create: vi.fn() } as never,
    { importFailed: vi.fn() } as never,
    new ImportRunService(
      { ...mocks.prisma, ...prismaExtras } as unknown as PrismaService,
      { award: vi.fn(), awardMany: vi.fn(), revokeBySource: vi.fn() } as never,
      { evaluate: vi.fn() } as never,
      {
        emitToUser: vi.fn(),
        isOnline: vi.fn().mockResolvedValue(true),
      } as never,
    ),
  );
  return { service, mocks };
}

async function runToEnd(
  service: ImportJobService,
  userId: string,
  jobId: string,
) {
  for (let i = 0; i < 100; i++) {
    if (service.getJob(userId, jobId).status !== "running") break;
    await new Promise((resolve) => setImmediate(resolve));
  }

  return service.getJob(userId, jobId);
}

function items(plan: ImportPlanResponseDto): ImportPlanItemResponseDto[] {
  return plan.groups.flatMap((g) => g.items);
}

function byKey(
  plan: ImportPlanResponseDto,
  key: string,
): ImportPlanItemResponseDto | undefined {
  return items(plan).find((it) => it.key === key);
}

describe("SteamImportSource (via ImportJobService)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("matches owned games to IGDB, filtering adult titles and grouping by status", async () => {
    const { service, mocks } = build({
      igdb: {
        matchSteamAppIds: vi.fn().mockResolvedValue(
          new Map([
            ["10", "100"],
            ["20", "200"],
            ["30", "300"],
          ]),
        ),
        getDetailsByIds: vi
          .fn()
          .mockResolvedValue([
            detail("100"),
            detail("200"),
            detail("300", true),
          ]),
      },
      prisma: {
        gameExternalId: {
          findMany: vi
            .fn()
            .mockResolvedValue([{ externalId: "200", gameItemId: "gi200" }]),
        },
        gameEntry: {
          findMany: vi.fn().mockResolvedValue([{ gameItemId: "gi200" }]),
          upsert: vi.fn(),
          deleteMany: vi.fn(),
        },
      },
    });

    mockFetchByUrl({
      GetOwnedGames: {
        response: {
          game_count: 4,
          games: [
            { appid: 10, playtime_forever: 600 },
            { appid: 20, playtime_forever: 100, playtime_2weeks: 30 },
            { appid: 30, playtime_forever: 50 }, // adult → filtered
            { appid: 40, playtime_forever: 5 }, // unmatched
          ],
        },
      },
    });

    const started = await service.startAnalyze("user1", "steam", {
      input: "76561197960287930",
    });
    const job = await runToEnd(service, "user1", started.id);

    expect(job.status).toBe("completed");
    expect(byKey(job.plan!, "g200")).toMatchObject({
      context: { kind: "game", playtimeMinutes: 100, recentlyPlayed: true },
    });
    expect(byKey(job.plan!, "u40")).toMatchObject({
      context: {
        kind: "game",
        playtimeMinutes: 5,
        recentlyPlayed: false,
        unknownTitle: true,
      },
    });
    // Adult (300) excluded entirely; 100 + 200 matched, 40 unmatched.
    expect(job.plan!.counts).toEqual({
      total: 3,
      matched: 2,
      unresolved: 1,
      apiErrors: 0,
    });
    expect(byKey(job.plan!, "g100")).toMatchObject({
      sourceTitle: "Game 100",
      context: { kind: "game", recentlyPlayed: false },
      defaultStatus: "BACKLOG",
      include: true,
      match: { source: "IGDB", sourceId: "100" },
    });
    expect(byKey(job.plan!, "g200")).toMatchObject({
      context: { kind: "game", recentlyPlayed: true },
      defaultStatus: "PLAYING",
      alreadyInLibrary: true,
      include: false, // already tracked
    });
    expect(byKey(job.plan!, "u40")).toMatchObject({
      match: null,
      context: { kind: "game" },
    });
    expect(mocks.igdb.matchSteamAppIds).toHaveBeenCalledWith([
      "10",
      "20",
      "30",
      "40",
    ]);
  });

  it("resolves a vanity profile URL through Steam", async () => {
    const { service } = build();
    const fetchMock = mockFetchByUrl({
      ResolveVanityURL: {
        response: { success: 1, steamid: "76561190000000000" },
      },
      GetOwnedGames: { response: { game_count: 0, games: [] } },
    });

    const started = await service.startAnalyze("user1", "steam", {
      input: "https://steamcommunity.com/id/gaben",
    });
    const job = await runToEnd(service, "user1", started.id);

    expect(job.status).toBe("completed");
    const vanityCall = fetchMock.mock.calls.find(([u]) =>
      String(u).includes("ResolveVanityURL"),
    );
    expect(String(vanityCall?.[0])).toContain("vanityurl=gaben");
  });

  // The input went to Steam's API as is, up to the 24 MB body limit
  // (audit 2026-11-17, SEC-31).
  it.each([
    ["a sentence", "my steam is gaben please"],
    ["a huge value", "a".repeat(5_000)],
    ["another site's URL", "https://example.com/id/gaben"],
  ])("refuses %s before calling Steam", async (_label, input) => {
    const { service } = build();
    const fetchMock = mockFetchByUrl({});

    await expect(
      service.startAnalyze("user1", "steam", { input }),
    ).rejects.toMatchObject({ code: ErrorCode.ImportSteamProfileNotFound });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails the job with a clear error when the profile is private", async () => {
    const { service } = build();
    mockFetchByUrl({ GetOwnedGames: { response: {} } });

    const started = await service.startAnalyze("user1", "steam", {
      input: "76561197960287930",
    });
    const job = await runToEnd(service, "user1", started.id);

    expect(job.status).toBe("failed");
    expect(job.errorCode).toBe(ErrorCode.ImportSteamLibraryPrivate);
  });

  it("commit counts a matched game IGDB no longer returns as not found", async () => {
    const { service } = build({
      igdb: {
        matchSteamAppIds: vi.fn().mockResolvedValue(
          new Map([
            ["10", "100"],
            ["20", "200"],
          ]),
        ),
        // Both found at analysis; by the commit, IGDB no longer has 200.
        getDetailsByIds: vi
          .fn()
          .mockResolvedValueOnce([detail("100"), detail("200")])
          .mockResolvedValue([detail("100")]),
      },
      gameItemService: {
        persistDetails: vi.fn().mockResolvedValue({ id: "gi-100" }),
      },
    });
    mockFetchByUrl({
      GetOwnedGames: {
        response: {
          game_count: 2,
          games: [
            { appid: 10, playtime_forever: 60 },
            { appid: 20, playtime_forever: 60 },
          ],
        },
      },
    });

    const analyzed = await service.startAnalyze("user1", "steam", {
      input: "76561197960287930",
    });
    await runToEnd(service, "user1", analyzed.id);
    const committed = service.commit("user1", "steam", analyzed.id, {
      include: ["g100", "g200"],
    });
    const job = await runToEnd(service, "user1", committed.id);

    expect(job.status).toBe("completed");
    expect(job.report!.tiles).toContainEqual(
      expect.objectContaining({ id: "notFound", value: 1 }),
    );
  });

  it("commit persists chosen games and skips adult titles disabled at commit time", async () => {
    const { service, mocks } = build({
      igdb: {
        matchSteamAppIds: vi.fn().mockResolvedValue(
          new Map([
            ["10", "100"],
            ["30", "300"],
          ]),
        ),
        getDetailsByIds: vi
          .fn()
          .mockResolvedValue([detail("100"), detail("300", true)]),
      },
      gameItemService: {
        persistDetails: vi
          .fn()
          .mockImplementation((_s, d: ProviderGameDetails) =>
            Promise.resolve({ id: `gi-${d.summary.sourceId}` }),
          ),
      },
      ageGate: {
        // Opted-in during analyze (300 lands in the plan), opted-out at commit.
        allowsAdultContent: vi
          .fn()
          .mockResolvedValueOnce(true)
          .mockResolvedValue(false),
      },
    });

    mockFetchByUrl({
      GetOwnedGames: {
        response: {
          game_count: 2,
          games: [
            { appid: 10, playtime_forever: 600 },
            { appid: 30, playtime_forever: 50 },
          ],
        },
      },
    });

    const analyzed = await service.startAnalyze("user1", "steam", {
      input: "76561197960287930",
    });
    await runToEnd(service, "user1", analyzed.id);

    const committed = service.commit("user1", "steam", analyzed.id, {
      include: ["g100", "g300"],
      statuses: { g100: "PLAYING" },
    });
    const job = await runToEnd(service, "user1", committed.id);

    expect(job.status).toBe("completed");
    // Only the non-adult game is written; 300 is skipped by the commit guard.
    expect(job.report!.tiles).toMatchObject([
      { id: "PLAYING", value: 1 },
      { id: "playtime", value: 10 },
    ]);
    expect(mocks.gameItemService.persistDetails).toHaveBeenCalledTimes(1);
    expect(mocks.prisma.gameEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          userId: "user1",
          gameItemId: "gi-100",
          status: "PLAYING",
          playtimeMinutes: 600,
          ownershipStatus: "DIGITAL",
          ownershipSource: "Steam",
        }),
        update: {
          playtimeMinutes: 600,
          steamPlaytimeMinutes: 600,
          steamSyncedAt: expect.any(Date),
        },
      }),
    );
    expect(mocks.prisma.gameEntry.deleteMany).not.toHaveBeenCalled();
  });

  // The plan proposed PLAYING for a game played lately, but the commit wrote
  // BACKLOG unless the client sent it back (audit 2026-11-17, BUG-70).
  it.each([
    ["no status sent", undefined],
    ["an unknown status", { g100: "WHATEVER" }],
  ])(
    "commit falls back to the plan's proposed status with %s",
    async (_label, statuses) => {
      const { service, mocks } = build({
        igdb: {
          matchSteamAppIds: vi.fn().mockResolvedValue(new Map([["10", "100"]])),
          getDetailsByIds: vi.fn().mockResolvedValue([detail("100")]),
        },
        gameItemService: {
          persistDetails: vi.fn().mockResolvedValue({ id: "gi-100" }),
        },
      });
      mockFetchByUrl({
        GetOwnedGames: {
          response: {
            game_count: 1,
            games: [{ appid: 10, playtime_forever: 600, playtime_2weeks: 30 }],
          },
        },
      });

      const analyzed = await service.startAnalyze("user1", "steam", {
        input: "76561197960287930",
      });
      await runToEnd(service, "user1", analyzed.id);
      const committed = service.commit("user1", "steam", analyzed.id, {
        include: ["g100"],
        statuses,
      });
      const job = await runToEnd(service, "user1", committed.id);

      expect(job.status).toBe("completed");
      expect(mocks.prisma.gameEntry.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ status: "PLAYING" }),
        }),
      );
    },
  );
});
