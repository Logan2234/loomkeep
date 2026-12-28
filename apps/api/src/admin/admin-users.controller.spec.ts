import { Prisma } from "@prisma/client";
import { vi, type Mock } from "vitest";
import { AccountDeletionService } from "../account/account-deletion.service";
import type { DataExportService } from "../account/data-export.service";
import type { ScheduledDeletionService } from "../account/scheduled-deletion.service";
import type { AuthService } from "../auth/auth.service";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import type { ChatService } from "../chat/chat.service";
import { ConversationService } from "../chat/conversation.service";
import type { CommentService } from "../comments/comment.service";
import { AppException } from "../common/app.exception";
import { DEFAULT_PAGE_SIZE } from "../common/pagination.util";
import type { EntitlementService } from "../entitlements/entitlement.service";
import type { EventsGateway } from "../events/events.gateway";
import type { XpService } from "../gamification/xp.service";
import type { ImportJobService } from "../import/import-job.service";
import type { ListMemberService } from "../lists/list-member.service";
import type { ListService } from "../lists/list.service";
import type { MailService } from "../mail/mail.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { ModerationReasonBody } from "../reports/dto/moderation-reason.dto";
import type { ModerationDecisionService } from "../reports/moderation-decision.service";
import type { ReportService } from "../reports/report.service";
import type { ReviewService } from "../reviews/review.service";
import type { SecurityEventService } from "../security/security-event.service";
import type { FollowService } from "../social/follow.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminUsersService } from "./admin-users.service";

/** A `User` row as the list reads it, with what each test sets. */
function userRow(overrides: Record<string, unknown>) {
  return {
    email: "a@example.com",
    username: "a",
    displayName: "A",
    emailVerified: true,
    role: "USER",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    lastActiveAt: null,
    inactivityWarningSentAt: null,
    enabledDomains: ["MEDIA"],
    onboarding: { onboardedAt: new Date("2026-01-01T00:00:00.000Z") },
    mfa: { totpEnabled: false, emailEnabled: false },
    _count: { webauthnCredentials: 0 },
    ...overrides,
  };
}

function jwtPayload(sub: string): JwtPayload {
  return { sub, email: `${sub}@example.com` };
}

const REASON_BODY: ModerationReasonBody = {
  reasonText: "Comptes multiples créés pour contourner une sanction.",
  legalBasis: "TOS_BREACH",
  tosClause: "§10 — Manipulation et abus du service",
};

function makeController() {
  const prisma = {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    userEntitlement: { findMany: vi.fn().mockResolvedValue([]) },
    importRun: { updateMany: vi.fn() },
    securityEvent: { updateMany: vi.fn() },
    invitation: { updateMany: vi.fn() },
    reviewRevision: { deleteMany: vi.fn() },
    mediaEntry: {
      count: vi.fn(),
      findMany: vi.fn(),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    gameEntry: {
      count: vi.fn(),
      findMany: vi.fn(),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    bookEntry: { count: vi.fn(), groupBy: vi.fn().mockResolvedValue([]) },
    musicEntry: { count: vi.fn(), groupBy: vi.fn().mockResolvedValue([]) },
    podcastEntry: { count: vi.fn(), groupBy: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const authService = {
    revokeAllSessions: vi.fn(),
    resendVerificationEmail: vi.fn(),
    requestPasswordReset: vi.fn(),
    issuePasswordResetUrl: vi.fn(),
  } as unknown as AuthService;
  const dataExport = {
    buildExport: vi.fn(),
  } as unknown as DataExportService;
  const securityEvents = {
    record: vi.fn(),
    forgetIps: vi.fn(),
  } as unknown as SecurityEventService;
  const reviews = { listMine: vi.fn() } as unknown as ReviewService;
  const comments = { listByAuthor: vi.fn() } as unknown as CommentService;
  const follows = {
    listFollowers: vi.fn(),
    listFollowing: vi.fn(),
  } as unknown as FollowService;
  const reports = { listAgainstUser: vi.fn() } as unknown as ReportService;
  const lists = { listEditable: vi.fn() } as unknown as ListService;
  const listMembers = {
    reassignOwnedListsOnAccountDeletion: vi.fn(),
  } as unknown as ListMemberService;
  const moderationDecisions = {
    record: vi.fn(),
  } as unknown as ModerationDecisionService;
  const entitlements = {
    setPlan: vi.fn().mockResolvedValue({ plan: "PREMIUM" }),
  } as unknown as EntitlementService;
  const xp = { adjust: vi.fn().mockResolvedValue(150) } as unknown as XpService;
  const mail = { send: vi.fn() } as unknown as MailService;
  const accountDeletion = new AccountDeletionService(
    prisma,
    listMembers,
    securityEvents,
    mail,
    authService,
    { eraseAuthor: vi.fn() } as unknown as ChatService,
    { purgeEmptyConversations: vi.fn() } as unknown as ConversationService,
  );

  const scheduledDeletions = {
    cancelByAdmin: vi.fn(),
  } as unknown as ScheduledDeletionService;
  const controller = new AdminUsersController(
    authService,
    dataExport,
    securityEvents,
    reviews,
    comments,
    follows,
    reports,
    lists,
    moderationDecisions,
    entitlements,
    xp,
    accountDeletion,
    scheduledDeletions,
    new AdminUsersService(
      prisma,
      {
        connectedUserIds: vi.fn().mockResolvedValue(new Set(["user-1"])),
      } as unknown as EventsGateway,
      {
        listRunningImports: vi.fn().mockReturnValue([]),
      } as unknown as ImportJobService,
    ),
  );
  return {
    controller,
    prisma,
    authService,
    dataExport,
    securityEvents,
    moderationDecisions,
    entitlements,
    xp,
    lists,
    listMembers,
    mail,
  };
}

describe("AdminUsersController.listUsers", () => {
  it("maps each account's persisted lastActiveAt/inactivityWarningSentAt", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([
      userRow({
        id: "user-1",
        lastActiveAt: new Date("2026-02-01T00:00:00.000Z"),
        inactivityWarningSentAt: new Date("2026-02-15T00:00:00.000Z"),
      }),
      userRow({
        id: "user-2",
        email: "b@example.com",
        username: "b",
        displayName: "B",
        emailVerified: false,
      }),
    ]);

    const result = await controller.listUsers();

    expect(result.hasMore).toBe(false);
    expect(result.items[0].lastActiveAt).toBe("2026-02-01T00:00:00.000Z");
    expect(result.items[0].inactivityWarningSentAt).toBe(
      "2026-02-15T00:00:00.000Z",
    );
    expect(result.items[1].lastActiveAt).toBeNull();
    expect(result.items[1].inactivityWarningSentAt).toBeNull();
  });

  it("paginates with skip/take derived from the page query param", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await controller.listUsers(undefined, undefined, "3");

    // take is limit + 1 (over-fetch by one to derive hasMore).
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 2 * DEFAULT_PAGE_SIZE,
        take: DEFAULT_PAGE_SIZE + 1,
      }),
    );
  });

  it("applies the search/filter query params to the where clause", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await controller.listUsers("alice", "unverified");

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { email: { contains: "alice", mode: "insensitive" } },
            { username: { contains: "alice", mode: "insensitive" } },
            { displayName: { contains: "alice", mode: "insensitive" } },
          ],
          emailVerified: false,
        },
      }),
    );
  });

  it("filters assigned Premium plans before pagination", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await controller.listUsers(undefined, "premium", "2");

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { entitlement: { is: { plan: "PREMIUM" } } },
        skip: DEFAULT_PAGE_SIZE,
        take: DEFAULT_PAGE_SIZE + 1,
      }),
    );
  });

  it("combines date, MFA, newsletter, push and active-session filters", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await controller.listUsers(
      undefined,
      undefined,
      undefined,
      undefined,
      "2026-09-01T22:00:00.000Z",
      "2026-10-01T22:00:00.000Z",
      "2026-08-01T22:00:00.000Z",
      "2026-09-01T22:00:00.000Z",
      "yes",
      "yes",
      "yes",
      "yes",
    );

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: {
            gte: new Date("2026-09-01T22:00:00.000Z"),
            lt: new Date("2026-10-01T22:00:00.000Z"),
          },
          lastActiveAt: {
            gte: new Date("2026-08-01T22:00:00.000Z"),
            lt: new Date("2026-09-01T22:00:00.000Z"),
          },
          AND: [
            {
              OR: [
                {
                  mfa: {
                    is: { OR: [{ totpEnabled: true }, { emailEnabled: true }] },
                  },
                },
                { webauthnCredentials: { some: {} } },
              ],
            },
          ],
          preferences: { notifyNewsletter: true },
          pushSubscriptions: { some: {} },
          refreshTokens: {
            some: {
              expiresAt: { gt: expect.any(Date) },
              lastUsedAt: { gte: expect.any(Date) },
            },
          },
        }),
      }),
    );
  });

  it("selects accounts without MFA, push subscriptions or active sessions", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await controller.listUsers(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "no",
      "no",
      "no",
      "no",
    );

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            {
              NOT: {
                mfa: {
                  is: { OR: [{ totpEnabled: true }, { emailEnabled: true }] },
                },
              },
            },
          ],
          webauthnCredentials: { none: {} },
          preferences: { notifyNewsletter: false },
          pushSubscriptions: { none: {} },
          refreshTokens: {
            none: {
              expiresAt: { gt: expect.any(Date) },
              lastUsedAt: { gte: expect.any(Date) },
            },
          },
        },
      }),
    );
  });
});

describe("AdminUsersController.listUsers columns, filters and sorting", () => {
  const listWith = (
    controller: AdminUsersController,
    args: { filter?: string; domain?: string; sort?: string; dir?: string },
  ) =>
    controller.listUsers(
      undefined,
      args.filter,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      args.domain,
      args.sort,
      args.dir,
    );

  it("adds library counts, domains, second factors, onboarding and presence to each row", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([
      userRow({
        id: "user-1",
        enabledDomains: ["MEDIA", "BOOKS"],
        mfa: { totpEnabled: true, emailEnabled: false },
        _count: { webauthnCredentials: 2 },
        onboarding: null,
      }),
    ]);
    (prisma.mediaEntry.groupBy as Mock).mockResolvedValue([
      { userId: "user-1", _count: 12 },
    ]);
    (prisma.bookEntry.groupBy as Mock).mockResolvedValue([
      { userId: "user-1", _count: 3 },
    ]);

    const [row] = (await controller.listUsers()).items;

    expect(row).toMatchObject({
      libraryCounts: { media: 12, games: 0, books: 3, music: 0, podcasts: 0 },
      enabledDomains: ["MEDIA", "BOOKS"],
      secondFactors: ["TOTP", "WEBAUTHN"],
      onboarded: false,
      online: true,
    });
  });

  it("filters suspended, not onboarded and long inactive accounts, and by domain", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await listWith(controller, { filter: "suspended", domain: "GAMES" });
    expect(prisma.user.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          suspendedUntil: { gt: expect.any(Date) },
          enabledDomains: { has: "GAMES" },
        },
      }),
    );

    await listWith(controller, { filter: "onboarding" });
    expect(prisma.user.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { NOT: { onboarding: { onboardedAt: { not: null } } } },
      }),
    );

    await listWith(controller, { filter: "inactive", domain: "nope" });
    expect(prisma.user.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { lastActiveAt: { lt: expect.any(Date) } },
      }),
    );
  });

  it("sorts by last activity with never-seen accounts last", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([]);

    await listWith(controller, { sort: "active" });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { lastActiveAt: { sort: "desc", nulls: "last" } },
          { id: "asc" },
        ],
      }),
    );
  });

  it("ranks by library size across every domain before paginating", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock)
      .mockResolvedValueOnce([
        { id: "small", score: null },
        { id: "big", score: null },
        { id: "empty", score: null },
      ])
      .mockResolvedValueOnce([
        userRow({ id: "small" }),
        userRow({ id: "big" }),
        userRow({ id: "empty" }),
      ]);
    (prisma.mediaEntry.groupBy as Mock).mockResolvedValue([
      { userId: "small", _count: 2 },
      { userId: "big", _count: 5 },
    ]);
    (prisma.musicEntry.groupBy as Mock).mockResolvedValue([
      { userId: "big", _count: 4 },
    ]);

    const { items } = await listWith(controller, { sort: "library" });

    expect(items.map((u) => u.id)).toEqual(["big", "small", "empty"]);
  });

  it("ranks by XP, an account without a score counting as zero, ascending on request", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock)
      .mockResolvedValueOnce([
        { id: "high", score: { xp: 900 } },
        { id: "none", score: null },
        { id: "low", score: { xp: 10 } },
      ])
      .mockResolvedValueOnce([
        userRow({ id: "high" }),
        userRow({ id: "none" }),
        userRow({ id: "low" }),
      ]);

    const { items } = await listWith(controller, { sort: "xp", dir: "asc" });

    expect(items.map((u) => u.id)).toEqual(["none", "low", "high"]);
  });
});

describe("AdminUsersController.listUserOptions", () => {
  it("searches and paginates the compact account picker", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findMany as Mock).mockResolvedValue([
      { id: "user-1", displayName: "Alice", email: "alice@example.com" },
      { id: "user-2", displayName: "Alicia", email: "alicia@example.com" },
      { id: "user-3", displayName: "Alix", email: "alix@example.com" },
    ]);

    await expect(controller.listUserOptions("ali", "2", "2")).resolves.toEqual({
      items: [
        { id: "user-1", displayName: "Alice", email: "alice@example.com" },
        { id: "user-2", displayName: "Alicia", email: "alicia@example.com" },
      ],
      hasMore: true,
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { id: "ali" },
          { email: { contains: "ali", mode: "insensitive" } },
          { username: { contains: "ali", mode: "insensitive" } },
          { displayName: { contains: "ali", mode: "insensitive" } },
        ],
      },
      orderBy: [{ displayName: "asc" }, { id: "asc" }],
      select: { id: true, displayName: true, email: true },
      skip: 2,
      take: 3,
    });
  });
});

describe("AdminUsersController.getUserLibraryStats", () => {
  it("counts every persisted library domain, splitting media by type", async () => {
    const { controller, prisma } = makeController();
    (prisma.mediaEntry.count as Mock)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(2);
    (prisma.gameEntry.count as Mock).mockResolvedValue(4);
    (prisma.bookEntry.count as Mock).mockResolvedValue(6);
    (prisma.musicEntry.count as Mock).mockResolvedValue(1);
    (prisma.podcastEntry.count as Mock).mockResolvedValue(2);

    await expect(controller.getUserLibraryStats("user-2")).resolves.toEqual({
      movies: 3,
      series: 5,
      anime: 2,
      games: 4,
      books: 6,
      music: 1,
      podcasts: 2,
      total: 23,
    });

    expect(prisma.mediaEntry.count).toHaveBeenCalledWith({
      where: { userId: "user-2", mediaItem: { type: "MOVIE" } },
    });
    expect(prisma.mediaEntry.count).toHaveBeenCalledWith({
      where: { userId: "user-2", mediaItem: { type: "SERIES" } },
    });
    expect(prisma.mediaEntry.count).toHaveBeenCalledWith({
      where: { userId: "user-2", mediaItem: { type: "ANIME" } },
    });
  });
});

describe("AdminUsersController.getUserLibrary", () => {
  const createdAt = new Date("2026-01-02T03:04:05.000Z");

  it("lists the works of a media tile with their page link", async () => {
    const { controller, prisma } = makeController();
    (prisma.mediaEntry.findMany as Mock).mockResolvedValue([
      {
        id: "entry-1",
        status: "WATCHING",
        favorite: true,
        createdAt,
        mediaItem: {
          title: "Dune",
          type: "MOVIE",
          coverUrl: "https://img/dune.jpg",
          canonicalSource: "TMDB",
          externalIds: [{ source: "TMDB", externalId: "438631" }],
        },
      },
    ]);

    await expect(
      controller.getUserLibrary("user-2", "movies"),
    ).resolves.toEqual({
      items: [
        {
          id: "entry-1",
          title: "Dune",
          imageUrl: "https://img/dune.jpg",
          href: "/app/media/movie/438631",
          status: "WATCHING",
          favorite: true,
          addedAt: createdAt.toISOString(),
        },
      ],
      hasMore: false,
    });
    expect(prisma.mediaEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-2", mediaItem: { type: "MOVIE" } },
        skip: 0,
      }),
    );
  });

  it("reads games from their own table and flags a further page", async () => {
    const { controller, prisma } = makeController();
    const row = (id: string) => ({
      id,
      status: "BACKLOG",
      favorite: false,
      createdAt,
      gameItem: {
        title: id,
        coverUrl: null,
        canonicalSource: "IGDB",
        externalIds: [],
      },
    });
    (prisma.gameEntry.findMany as Mock).mockResolvedValue([row("a"), row("b")]);

    const result = await controller.getUserLibrary("user-2", "games", "1", "1");

    expect(result.hasMore).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: "a", href: null });
  });
});

describe("AdminUsersController.updateUserRole", () => {
  it("rejects an admin demoting themselves", async () => {
    const { controller } = makeController();

    await expect(
      controller.updateUserRole(
        "user-1",
        { role: "USER" },
        jwtPayload("user-1"),
      ),
    ).rejects.toThrow(AppException);
  });

  it("allows an admin granting/revoking another account's role", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.update as Mock).mockResolvedValue({
      role: "ADMIN",
    });

    const result = await controller.updateUserRole(
      "user-2",
      { role: "ADMIN" },
      jwtPayload("user-1"),
    );

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-2" },
      data: { role: "ADMIN" },
    });
    expect(result).toEqual({ role: "ADMIN" });
  });

  it("allows an admin keeping their own ADMIN role", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.update as Mock).mockResolvedValue({
      role: "ADMIN",
    });

    await expect(
      controller.updateUserRole(
        "user-1",
        { role: "ADMIN" },
        jwtPayload("user-1"),
      ),
    ).resolves.toEqual({ role: "ADMIN" });
  });
});

describe("AdminUsersController.updateUserPlan", () => {
  it("delegates to EntitlementService.setPlan and returns the resulting plan", async () => {
    const { controller, entitlements } = makeController();

    const result = await controller.updateUserPlan("user-2", {
      plan: "PREMIUM",
    });

    expect(entitlements.setPlan).toHaveBeenCalledWith(
      "user-2",
      "PREMIUM",
      null,
    );
    expect(result).toEqual({ plan: "PREMIUM", expiresAt: null });
  });

  it("passes on the end date an admin grants premium until", async () => {
    const { controller, entitlements } = makeController();
    (entitlements.setPlan as Mock).mockResolvedValueOnce({
      plan: "PREMIUM",
      expiresAt: new Date("2026-12-31T23:59:59.999Z"),
    });

    const result = await controller.updateUserPlan("user-2", {
      plan: "PREMIUM",
      expiresAt: "2026-12-31T23:59:59.999Z",
    });

    expect(entitlements.setPlan).toHaveBeenCalledWith(
      "user-2",
      "PREMIUM",
      new Date("2026-12-31T23:59:59.999Z"),
    );
    expect(result).toEqual({
      plan: "PREMIUM",
      expiresAt: "2026-12-31T23:59:59.999Z",
    });
  });
});

describe("AdminUsersController.adjustUserXp", () => {
  it("applies the adjustment and returns the account's new total", async () => {
    const { controller, prisma, xp } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue({ id: "u1" });

    await expect(
      controller.adjustUserXp("u1", { amount: -50 }),
    ).resolves.toEqual({ xp: 150 });
    expect(xp.adjust).toHaveBeenCalledWith("u1", -50);
  });

  it("404s an unknown account without touching the ledger", async () => {
    const { controller, prisma, xp } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(
      controller.adjustUserXp("ghost", { amount: 10 }),
    ).rejects.toMatchObject({ code: "user.not_found" });
    expect(xp.adjust).not.toHaveBeenCalled();
  });
});

describe("AdminUsersController.getUserExport", () => {
  it("delegates to DataExportService for the target account", async () => {
    const { controller, dataExport } = makeController();
    (dataExport.buildExport as Mock).mockResolvedValue({
      exportedAt: "now",
    });

    const result = await controller.getUserExport("user-2");

    expect(dataExport.buildExport).toHaveBeenCalledWith("user-2");
    expect(result).toEqual({ exportedAt: "now" });
  });
});

describe("AdminUsersController.resendVerification", () => {
  it("delegates to AuthService for the target account", async () => {
    const { controller, authService } = makeController();

    await controller.resendVerification("user-2");

    expect(authService.resendVerificationEmail).toHaveBeenCalledWith("user-2");
  });
});

describe("AdminUsersController.sendPasswordResetLink", () => {
  it("throws NotFoundException when no account matches", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(controller.sendPasswordResetLink("nobody")).rejects.toThrow(
      AppException,
    );
  });

  it("requests a reset for the target account's email", async () => {
    const { controller, prisma, authService } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue({
      email: "alice@example.com",
    });

    await controller.sendPasswordResetLink("user-2");

    expect(authService.requestPasswordReset).toHaveBeenCalledWith(
      "alice@example.com",
      { required: true },
    );
  });
});

describe("AdminUsersController.issuePasswordResetUrl", () => {
  // Filed under the acting admin: the target's own activity page would show
  // them the admin's address and browser.
  it("hands the link over and traces who took it, for whom", async () => {
    const { controller, authService, securityEvents } = makeController();
    (authService.issuePasswordResetUrl as Mock).mockResolvedValue({
      url: "https://media.example.org/reset-password?token=abc",
      username: "camille",
    });

    await expect(
      controller.issuePasswordResetUrl("user-2", {
        sub: "admin-1",
      } as JwtPayload),
    ).resolves.toEqual({
      url: "https://media.example.org/reset-password?token=abc",
    });
    expect(securityEvents.record).toHaveBeenCalledWith({
      type: "PASSWORD_RESET_LINK_ISSUED",
      userId: "admin-1",
      detail: "camille",
    });
  });
});

describe("AdminUsersController.deleteUser", () => {
  it("revokes sessions, preserves edited lists and purges identifying records after the moderation notice", async () => {
    const {
      controller,
      prisma,
      authService,
      listMembers,
      mail,
      moderationDecisions,
    } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue({
      id: "user-2",
      email: "bob@example.com",
      username: "bob",
      locale: "en",
    });
    const calls: string[] = [];
    (moderationDecisions.record as Mock).mockImplementation(async () => {
      calls.push("notice");
    });
    (authService.revokeAllSessions as Mock).mockImplementation(async () => {
      calls.push("revoke");
    });
    (prisma.user.delete as Mock).mockImplementation(async () => {
      calls.push("delete");
    });
    await controller.deleteUser("user-2", jwtPayload("user-1"), REASON_BODY);
    expect(calls).toEqual(["notice", "revoke", "delete"]);
    expect(
      listMembers.reassignOwnedListsOnAccountDeletion,
    ).toHaveBeenCalledWith("user-2");
    expect(prisma.securityEvent.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-2", type: { not: "USER_DELETED" } },
      data: { detail: null },
    });
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
      where: { email: { equals: "bob@example.com", mode: "insensitive" } },
      data: { email: null },
    });
    expect(prisma.reviewRevision.deleteMany).toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });
  it("rejects an admin deleting their own account", async () => {
    const { controller } = makeController();

    await expect(
      controller.deleteUser("user-1", jwtPayload("user-1"), REASON_BODY),
    ).rejects.toThrow(AppException);
  });

  it("throws NotFoundException when no account matches", async () => {
    const { controller, prisma } = makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(
      controller.deleteUser("nobody", jwtPayload("user-1"), REASON_BODY),
    ).rejects.toThrow(AppException);
  });

  it("records USER_DELETED and the DSA art. 17 moderation decision before deleting the account", async () => {
    const { controller, prisma, securityEvents, moderationDecisions } =
      makeController();
    (prisma.user.findUnique as Mock).mockResolvedValue({
      id: "user-2",
      email: "bob@example.com",
      username: "bob",
    });

    await controller.deleteUser("user-2", jwtPayload("user-1"), REASON_BODY);

    expect(securityEvents.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "USER_DELETED",
        userId: "user-2",
      }),
    );
    expect(securityEvents.forgetIps).toHaveBeenCalledWith("user-2");
    expect(moderationDecisions.record).toHaveBeenCalledWith(
      expect.objectContaining({
        measure: "ACCOUNT_DELETED",
        targetType: "USER",
        targetId: "user-2",
        subjectUserId: "user-2",
        subjectEmail: "bob@example.com",
        subjectUsername: "bob",
        reasonText: REASON_BODY.reasonText,
        decidedById: "user-1",
      }),
    );
    expect(prisma.importRun.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-2" },
      data: { summary: null, error: null, details: Prisma.DbNull },
    });
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-2" },
    });
  });
});
