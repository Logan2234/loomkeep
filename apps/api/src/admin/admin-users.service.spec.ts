import { vi } from "vitest";
import type { EventsGateway } from "../events/events.gateway";
import type { ImportJobService } from "../import/import-job.service";
import type { PrismaService } from "../prisma/prisma.service";
import { AdminUsersService } from "./admin-users.service";

const NOW = new Date("2026-11-22T12:00:00.000Z");

function makeService(
  user: Record<string, unknown> | null,
  {
    runningImports = [],
    importRuns = [],
  }: { runningImports?: object[]; importRuns?: object[] } = {},
) {
  const list = () => ({ findMany: vi.fn().mockResolvedValue([]) });
  const entries = () => ({
    findMany: vi.fn().mockResolvedValue([]),
    groupBy: vi.fn().mockResolvedValue([]),
  });
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(user) },
    userEntitlement: list(),
    mediaEntry: entries(),
    gameEntry: entries(),
    bookEntry: entries(),
    musicEntry: entries(),
    podcastEntry: entries(),
    mfaRecoveryCode: { count: vi.fn().mockResolvedValue(7) },
    apiKey: list(),
    userDevice: list(),
    pushSubscription: list(),
    securityEvent: list(),
    importRun: { findMany: vi.fn().mockResolvedValue(importRuns) },
    userAchievement: { count: vi.fn().mockResolvedValue(31) },
    listMember: { count: vi.fn().mockResolvedValue(2) },
    savedView: { count: vi.fn().mockResolvedValue(4) },
    review: { count: vi.fn().mockResolvedValue(7) },
    comment: { count: vi.fn().mockResolvedValue(3) },
    follow: { count: vi.fn().mockResolvedValue(5) },
    list: { count: vi.fn().mockResolvedValue(2) },
    moderationDecision: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "d1",
          measure: "WARNING",
          tosClause: "§6.2",
          decidedAt: new Date("2026-09-03T10:00:00.000Z"),
          decidedBy: null,
        },
      ]),
    },
    report: { count: vi.fn().mockResolvedValue(1) },
    block: { count: vi.fn().mockResolvedValue(0) },
  } as unknown as PrismaService;
  const events = {
    connectedUserIds: vi.fn().mockResolvedValue(new Set()),
  } as unknown as EventsGateway;
  const imports = {
    listRunningImports: vi.fn().mockReturnValue(runningImports),
  } as unknown as ImportJobService;
  return new AdminUsersService(prisma, events, imports);
}

const USER = {
  id: "u1",
  email: "camille@example.com",
  username: "camille",
  displayName: "Camille",
  emailVerified: true,
  role: "USER",
  createdAt: new Date("2026-03-14T00:00:00.000Z"),
  lastActiveAt: null,
  inactivityWarningSentAt: null,
  enabledDomains: ["MEDIA", "BOOKS"],
  onboardedAt: null,
  mfa: { totpEnabled: true, emailEnabled: false, passwordlessEnabled: true },
  _count: { webauthnCredentials: 2 },
  birthDate: new Date("1996-05-20T00:00:00.000Z"),
  acquisitionSource: "FRIEND",
  acquisitionSourceOther: null,
  acceptedTermsVersion: "2026-09",
  acceptedTermsAt: new Date("2026-03-14T00:00:00.000Z"),
  locale: "fr",
  timezone: "Europe/Paris",
  preferences: {
    watchRegion: "FR",
    watchProviderIds: [8, 337],
    notifyEmail: "WEEKLY",
    notifyPush: "DAILY",
    notifyNewsletter: false,
    defaultReviewVisibility: "FRIENDS",
    allowAdultContent: false,
  },
  newsletterOptInAt: null,
  profileAccess: "FRIENDS",
};

describe("AdminUsersService.detail", () => {
  it("gives an age bracket, never the birth date", async () => {
    const detail = await makeService(USER).detail("u1", NOW);

    expect(detail.journey.ageBracket).toBe("25-34");
    expect(JSON.stringify(detail)).not.toContain("1996");
  });

  it("gathers the security, preference, engagement and moderation facts", async () => {
    const detail = await makeService(USER).detail("u1", NOW);

    expect(detail.user.secondFactors).toEqual(["TOTP", "WEBAUTHN"]);
    expect(detail.security).toMatchObject({
      passkeys: 2,
      passwordless: true,
      recoveryCodesLeft: 7,
    });
    expect(detail.preferences).toMatchObject({
      watchRegion: "FR",
      watchProviderCount: 2,
      notifyPush: "DAILY",
    });
    expect(detail.engagement).toEqual({
      achievements: 31,
      sharedListMemberships: 2,
      savedViews: 4,
    });
    expect(detail.activity).toEqual({
      reviews: 7,
      comments: 3,
      followers: 5,
      following: 5,
      lists: 2,
      reports: 1,
    });
    expect(detail.moderation).toEqual({
      decisions: [
        {
          id: "d1",
          measure: "WARNING",
          tosClause: "§6.2",
          decidedAt: "2026-09-03T10:00:00.000Z",
          decidedByName: null,
        },
      ],
      reportsFiled: 1,
      blocking: 0,
      blockedBy: 0,
    });
  });

  // A commit's record reads as a failure until it ends (interrupted until
  // proven otherwise), so a running one must come from the live job.
  it("shows an import still running as running, not as failed", async () => {
    const service = makeService(USER, {
      runningImports: [
        {
          id: "live",
          userId: "u1",
          sourceId: "trakt",
          itemCount: 0,
          startedAt: "2026-11-22T11:00:00.000Z",
        },
        { id: "other", userId: "u2", sourceId: "steam" },
      ],
      importRuns: [],
    });

    const detail = await service.detail("u1", NOW);

    expect(detail.imports).toEqual([
      {
        id: "live",
        sourceId: "trakt",
        status: "RUNNING",
        itemCount: 0,
        finishedAt: null,
      },
    ]);
  });

  it("answers 404 for an unknown account", async () => {
    await expect(makeService(null).detail("nope", NOW)).rejects.toMatchObject({
      code: "admin.account_not_found",
    });
  });
});
