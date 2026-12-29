import { VisibilityAudience } from "@loomkeep/shared/enums";
import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { FollowService } from "./follow.service";
import { ProfileService } from "./profile.service";
import type { VisibilityService } from "./visibility.service";
import type { ViewerRelation } from "./visibility.util";

function relation(over: Partial<ViewerRelation>): ViewerRelation {
  return {
    isSelf: false,
    following: false,
    requested: false,
    followsYou: false,
    isFriend: false,
    blocking: false,
    blockedByTarget: false,
    isAdmin: false,
    ...over,
  };
}

function make(
  targetAccess: "PUBLIC" | "PRIVATE" | "GHOST",
  rel: ViewerRelation,
) {
  const prisma = {
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: "target", profileAccess: targetAccess }),
    },
  } as unknown as PrismaService;
  const visibility = {
    getRelation: vi.fn().mockResolvedValue(rel),
  } as unknown as VisibilityService;
  const follow = {
    listFollowers: vi.fn().mockResolvedValue([{ id: "u1" }]),
    listFollowing: vi.fn().mockResolvedValue([{ id: "u2" }]),
    withViewerRelation: vi.fn((_viewerId: string, users: unknown[]) =>
      Promise.resolve(users),
    ),
  } as unknown as FollowService;
  // Not exercised by these tests (only getProfile reads gamification config).
  const config = { get: vi.fn() } as unknown as ConfigService;
  return {
    svc: new ProfileService(prisma, visibility, follow, config),
    follow,
  };
}

describe("ProfileService.listFollowers/listFollowing", () => {
  it("returns the list for a public profile", async () => {
    const { svc, follow } = make("PUBLIC", relation({}));
    expect(await svc.listFollowers("viewer", "alice")).toEqual([{ id: "u1" }]);
    expect(follow.listFollowers).toHaveBeenCalledWith("target");
  });

  it("returns the list for an accepted friend of a private profile", async () => {
    const { svc, follow } = make(
      "PRIVATE",
      relation({ following: true, followsYou: true, isFriend: true }),
    );
    expect(await svc.listFollowing("viewer", "alice")).toEqual([{ id: "u2" }]);
    expect(follow.listFollowing).toHaveBeenCalledWith("target");
  });

  it("returns an empty list for a locked private stranger (no error)", async () => {
    const { svc, follow } = make("PRIVATE", relation({}));
    expect(await svc.listFollowers("viewer", "alice")).toEqual([]);
    expect(follow.listFollowers).not.toHaveBeenCalled();
  });

  it("404s for a GHOST profile", async () => {
    const { svc } = make("GHOST", relation({}));
    await expect(svc.listFollowers("viewer", "alice")).rejects.toThrow();
  });
});

describe("ProfileService.getProfile xp", () => {
  function makeFullProfile(opts: {
    rel: ViewerRelation;
    hideProgression?: boolean;
    activityAudience?: VisibilityAudience;
    gamificationEnabled?: boolean;
    userScoreXp?: number | null;
    role?: "USER" | "ADMIN";
    equippedBadgeKeys?: string[];
  }) {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "target",
          username: "alice",
          displayName: "Alice",
          bio: null,
          profileAccess: "PUBLIC",
          role: opts.role ?? "USER",
          createdAt: new Date("2024-01-01"),
          avatarUpdatedAt: null,
          preferences: { hideProgression: opts.hideProgression ?? false },
          equippedBadgeKeys: opts.equippedBadgeKeys ?? [],
        }),
      },
      userAchievement: {
        findMany: vi.fn().mockResolvedValue(
          (opts.equippedBadgeKeys ?? []).map((key) => ({
            key,
            unlockedAt: new Date("2026-01-01"),
          })),
        ),
      },
      follow: { count: vi.fn().mockResolvedValue(0) },
      review: { findMany: vi.fn().mockResolvedValue([]) },
      list: { findMany: vi.fn().mockResolvedValue([]) },
      // resolveFacet always returns true for a self-viewer regardless of the
      // audience setting, so the self-view tests below still hit these.
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      gameEntry: { count: vi.fn().mockResolvedValue(0) },
      bookEntry: { count: vi.fn().mockResolvedValue(0) },
      podcastEntry: { count: vi.fn().mockResolvedValue(0) },
      musicEntry: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
      gameSession: { findMany: vi.fn().mockResolvedValue([]) },
      bookSession: { findMany: vi.fn().mockResolvedValue([]) },
      musicRelisten: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
      userScore: {
        findUnique:
          opts.userScoreXp === undefined
            ? vi.fn().mockResolvedValue(null)
            : vi.fn().mockResolvedValue({ xp: opts.userScoreXp }),
      },
    } as unknown as PrismaService;

    const visibility = {
      getRelation: vi.fn().mockResolvedValue(opts.rel),
      getSettingsMap: vi.fn().mockResolvedValue(new Map()),
      // Force LIBRARY to NONE so this suite isolates the ACTIVITY facet.
      audienceFor: vi.fn((_settings, _domain, facet) =>
        facet === "ACTIVITY"
          ? (opts.activityAudience ?? VisibilityAudience.PUBLIC)
          : VisibilityAudience.NONE,
      ),
      toRelationshipDto: vi.fn().mockReturnValue({
        isSelf: opts.rel.isSelf,
        following: false,
        requested: false,
        followsYou: false,
        isFriend: false,
        blocking: false,
      }),
    } as unknown as VisibilityService;

    const follow = {} as unknown as FollowService;
    const config = {
      get: vi.fn((key: string) =>
        key === "GAMIFICATION_ENABLED" && opts.gamificationEnabled
          ? "true"
          : undefined,
      ),
    } as unknown as ConfigService;

    return new ProfileService(prisma, visibility, follow, config);
  }

  it("never shows a secret achievement, even one already equipped", async () => {
    const svc = makeFullProfile({
      rel: relation({}),
      gamificationEnabled: true,
      equippedBadgeKeys: ["hidden_gem", "omnivore"],
    });

    const { equippedBadges } = await svc.getProfile("viewer", "alice");

    expect(equippedBadges.map(({ key }) => key)).toEqual(["omnivore"]);
  });

  it("says whether the profile belongs to an administrator", async () => {
    const admin = makeFullProfile({ rel: relation({}), role: "ADMIN" });
    const member = makeFullProfile({ rel: relation({}) });

    expect((await admin.getProfile("target", "alice")).isAdmin).toBe(true);
    expect((await member.getProfile("target", "alice")).isAdmin).toBe(false);
  });

  it("returns 0 xp (not null) for a brand-new account with no UserScore row", async () => {
    const svc = makeFullProfile({
      rel: relation({ isSelf: true }),
      gamificationEnabled: true,
    });
    const profile = await svc.getProfile("target", "alice");
    expect(profile.xp).toBe(0);
  });

  it("shows the owner their real xp even when hideProgression is set", async () => {
    const svc = makeFullProfile({
      rel: relation({ isSelf: true }),
      hideProgression: true,
      gamificationEnabled: true,
      userScoreXp: 250,
    });
    const profile = await svc.getProfile("target", "alice");
    expect(profile.xp).toBe(250);
  });

  it("hides xp from another viewer when the target set hideProgression", async () => {
    const svc = makeFullProfile({
      rel: relation({}),
      hideProgression: true,
      gamificationEnabled: true,
      userScoreXp: 250,
    });
    const profile = await svc.getProfile("target", "alice");
    expect(profile.xp).toBeNull();
  });

  it("shows xp to another viewer whatever the ACTIVITY facet says", async () => {
    // Only `hideProgression` hides progress, as on the leaderboard and the
    // level badge next to reviews and comments.
    const svc = makeFullProfile({
      rel: relation({}),
      activityAudience: VisibilityAudience.NONE,
      gamificationEnabled: true,
      userScoreXp: 250,
    });
    const profile = await svc.getProfile("target", "alice");
    expect(profile.xp).toBe(250);
  });

  it("never touches UserScore and returns null xp when gamification is disabled", async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "target",
          username: "alice",
          displayName: "Alice",
          bio: null,
          profileAccess: "PUBLIC",
          createdAt: new Date("2024-01-01"),
          avatarUpdatedAt: null,
          hideProgression: false,
        }),
      },
      follow: { count: vi.fn().mockResolvedValue(0) },
      review: { findMany: vi.fn().mockResolvedValue([]) },
      list: { findMany: vi.fn().mockResolvedValue([]) },
      // resolveFacet always returns true for a self-viewer regardless of the
      // audience setting, so the self-view tests below still hit these.
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      gameEntry: { count: vi.fn().mockResolvedValue(0) },
      bookEntry: { count: vi.fn().mockResolvedValue(0) },
      podcastEntry: { count: vi.fn().mockResolvedValue(0) },
      musicEntry: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
      gameSession: { findMany: vi.fn().mockResolvedValue([]) },
      bookSession: { findMany: vi.fn().mockResolvedValue([]) },
      musicRelisten: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
      userScore: { findUnique: vi.fn() },
    } as unknown as PrismaService;
    const visibility = {
      getRelation: vi.fn().mockResolvedValue(relation({ isSelf: true })),
      getSettingsMap: vi.fn().mockResolvedValue(new Map()),
      audienceFor: vi.fn().mockReturnValue(VisibilityAudience.NONE),
      toRelationshipDto: vi.fn().mockReturnValue({}),
    } as unknown as VisibilityService;
    const follow = {} as unknown as FollowService;
    const config = { get: vi.fn() } as unknown as ConfigService;

    const svc = new ProfileService(prisma, visibility, follow, config);
    const profile = await svc.getProfile("target", "alice");

    expect(profile.xp).toBeNull();
    expect(prisma.userScore.findUnique).not.toHaveBeenCalled();
  });
});

describe("ProfileService.getProfile streak", () => {
  // By default a stranger viewing a public profile that keeps every facet on
  // "nobody".
  function makeStatsProfile(viewer: Partial<ViewerRelation> = {}) {
    const today = new Date();
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "target",
          username: "alice",
          displayName: "Alice",
          bio: null,
          profileAccess: "PUBLIC",
          createdAt: new Date("2024-01-01"),
          avatarUpdatedAt: null,
          hideProgression: false,
          equippedBadgeKeys: [],
        }),
      },
      follow: { count: vi.fn().mockResolvedValue(0) },
      review: { findMany: vi.fn().mockResolvedValue([]) },
      list: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: { count: vi.fn().mockResolvedValue(0) },
      gameEntry: { count: vi.fn().mockResolvedValue(0) },
      bookEntry: { count: vi.fn().mockResolvedValue(0) },
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
      gameSession: {
        findMany: vi.fn().mockResolvedValue([{ occurredAt: today }]),
      },
      bookSession: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { count: vi.fn().mockResolvedValue(0) },
      musicEntry: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      musicRelisten: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const visibility = {
      getRelation: vi.fn().mockResolvedValue(relation(viewer)),
      getSettingsMap: vi.fn().mockResolvedValue(new Map()),
      audienceFor: vi.fn().mockReturnValue(VisibilityAudience.NONE),
      toRelationshipDto: vi.fn().mockReturnValue({}),
    } as unknown as VisibilityService;
    const config = { get: vi.fn() } as unknown as ConfigService;

    return new ProfileService(
      prisma,
      visibility,
      {} as unknown as FollowService,
      config,
    );
  }

  it("shows the streak whatever the facets say", async () => {
    const svc = makeStatsProfile();

    const { activityStats } = await svc.getProfile("viewer", "alice");

    expect(activityStats.streakDays).toBe(1);
    expect(activityStats.streakSecuredToday).toBe(true);
  });

  it("tells which days of the week were active to their owner only", async () => {
    const own = await makeStatsProfile({ isSelf: true }).getProfile(
      "target",
      "alice",
    );
    const seen = await makeStatsProfile().getProfile("viewer", "alice");

    expect(own.activityStats.week.filter(Boolean)).toHaveLength(1);
    expect(seen.activityStats.week).toEqual([]);
  });
});

describe("ProfileService.libraryVisibility", () => {
  function makeWith(
    access: "PUBLIC" | "PRIVATE" | "GHOST",
    rel: ViewerRelation,
    audiences: Record<string, VisibilityAudience>,
  ) {
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: "target", profileAccess: access }),
      },
    } as unknown as PrismaService;
    const visibility = {
      getRelation: vi.fn().mockResolvedValue(rel),
      getSettingsMap: vi.fn().mockResolvedValue({}),
      audienceFor: vi.fn(
        (_settings: unknown, domain: string) =>
          audiences[domain] ?? VisibilityAudience.PUBLIC,
      ),
    } as unknown as VisibilityService;
    return new ProfileService(
      prisma,
      visibility,
      {} as FollowService,
      { get: vi.fn() } as unknown as ConfigService,
    );
  }

  it("lists only the domains whose library the viewer may see", async () => {
    const svc = makeWith("PUBLIC", relation({}), {
      GAMES: VisibilityAudience.NONE,
      BOOKS: VisibilityAudience.FRIENDS,
    });

    await expect(svc.libraryVisibility("viewer", "alice")).resolves.toEqual({
      userId: "target",
      isSelf: false,
      domains: ["MEDIA", "MUSIC", "PODCASTS"],
    });
  });

  it("shows nothing of a private profile to a stranger, without a 404", async () => {
    const svc = makeWith("PRIVATE", relation({}), {});

    await expect(svc.libraryVisibility("viewer", "alice")).resolves.toEqual({
      userId: "target",
      isSelf: false,
      domains: [],
    });
  });

  it("404s for a profile that must stay hidden", async () => {
    const svc = makeWith("GHOST", relation({}), {});

    await expect(svc.libraryVisibility("viewer", "alice")).rejects.toThrow();
  });
});
