import type { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { vi, type Mock } from "vitest";
import { notificationCopy } from "../notifications/notification-copy";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { ActivityService } from "../social/activity.service";
import type { VisibilityService } from "../social/visibility.service";
import type { ViewerRelation } from "../social/visibility.util";
import { stubAchievements, stubXp } from "../test-utils/stubs";
import { RatingService } from "./rating.service";
import { ReviewPublisherService } from "./review-publisher.service";
import { ReviewVoteService } from "./review-vote.service";
import { ReviewService } from "./review.service";

// Not exercised by most of these tests — kept plain so isGamificationEnabled
// resolves to `false` (config unset, flag fallback false), matching the
// deployment default.
const CONFIG = { get: vi.fn() } as unknown as ConfigService;

const VIEWER = "viewer";

function review(
  id: string,
  author: { id: string; profileAccess: string },
  visibility: string,
) {
  return {
    id,
    targetType: "MEDIA",
    targetId: "m1",
    rating: 8,
    text: null,
    visibility,
    spoilerTag: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    user: {
      id: author.id,
      username: author.id,
      displayName: author.id,
      profileAccess: author.profileAccess,
      preferences: { hideProgression: false },
    },
  };
}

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

function stubNotifications(): NotificationService {
  return {
    create: vi.fn(),
    copyFor: vi.fn(async () => notificationCopy("en")),
  } as unknown as NotificationService;
}

function make(
  rows: unknown[],
  relations: Record<string, ViewerRelation>,
  votes: {
    reviewId: string;
    value: "UP" | "DOWN";
    _count: { _all: number };
  }[] = [],
) {
  const prisma = {
    review: { findMany: vi.fn().mockResolvedValue(rows) },
    reviewVote: {
      groupBy: vi.fn().mockResolvedValue(votes),
      findMany: vi.fn().mockResolvedValue([]),
    },
    episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
    userScore: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const visibility = {
    getRelation: vi.fn((_v: string, target: { id: string }) =>
      Promise.resolve(relations[target.id] ?? relation({})),
    ),
    getRelations: vi.fn((_v: string, targets: { id: string }[]) =>
      Promise.resolve(
        new Map(targets.map((t) => [t.id, relations[t.id] ?? relation({})])),
      ),
    ),
  } as unknown as VisibilityService;
  const activity = { emit: vi.fn() } as unknown as ActivityService;
  return new ReviewService(
    prisma,
    visibility,
    stubXp(),
    CONFIG,
    stubAchievements(),
    new ReviewPublisherService(prisma, activity, stubXp()),
  );
}

const PAGE = { sort: "recent" as const, skip: 0, take: 20 };

/** The page's reviews, for the tests that only look at visibility. */
async function list(
  svc: ReviewService,
  page: Partial<typeof PAGE> | { sort: "useful" | "friends" } = {},
) {
  return (
    await svc.listForTarget(VIEWER, "MEDIA" as never, "m1", {
      ...PAGE,
      ...page,
    })
  ).items;
}

describe("ReviewService.listForTarget", () => {
  it("leaves the viewer's own review out: it has its own route", async () => {
    const svc = make(
      [
        review("mine", { id: VIEWER, profileAccess: "PRIVATE" }, "FRIENDS"),
        review("other", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      ],
      {},
    );
    expect((await list(svc)).map((r) => r.id)).toEqual(["other"]);
  });

  it("pages over the visible reviews only, so a hidden one never shortens a page", async () => {
    const rows = [
      review("r1", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("hidden", { id: "b", profileAccess: "PUBLIC" }, "FRIENDS"),
      review("r2", { id: "c", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("r3", { id: "d", profileAccess: "PUBLIC" }, "PUBLIC"),
    ];
    const svc = make(rows, {});
    const page = (skip: number) =>
      svc.listForTarget(VIEWER, "MEDIA" as never, "m1", {
        ...PAGE,
        skip,
        take: 2,
      });

    const first = await page(0);
    expect(first.items.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(first.hasMore).toBe(true);
    const second = await page(2);
    expect(second.items.map((r) => r.id)).toEqual(["r3"]);
    expect(second.hasMore).toBe(false);
  });

  it("asks for every author's relationship at once", async () => {
    const rows = [
      review("r1", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("r2", { id: "b", profileAccess: "PUBLIC" }, "PUBLIC"),
    ];
    const svc = make(rows, {});
    await list(svc);
    const visibility = (svc as unknown as { visibility: VisibilityService })
      .visibility;
    expect(visibility.getRelations).toHaveBeenCalledOnce();
    expect(visibility.getRelation).not.toHaveBeenCalled();
  });

  it("sorts by vote score, the newest first on a tie", async () => {
    const rows = [
      review("new", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("liked", { id: "b", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("old", { id: "c", profileAccess: "PUBLIC" }, "PUBLIC"),
    ];
    const svc = make(rows, {}, [
      { reviewId: "liked", value: "UP", _count: { _all: 3 } },
    ]);
    const out = await list(svc, { sort: "useful" });
    expect(out.map((r) => r.id)).toEqual(["liked", "new", "old"]);
    expect(out[0].voteScore).toBe(3);
  });

  it("keeps only friends' reviews, never a pseudonymous one", async () => {
    const rows = [
      review("friend", { id: "a", profileAccess: "PUBLIC" }, "FRIENDS"),
      review("stranger", { id: "b", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("ghost", { id: "g", profileAccess: "GHOST" }, "PUBLIC"),
    ];
    const svc = make(rows, {
      a: relation({ following: true, followsYou: true, isFriend: true }),
      g: relation({ isFriend: true }),
    });
    expect((await list(svc, { sort: "friends" })).map((r) => r.id)).toEqual([
      "friend",
    ]);
  });

  it("shows a GHOST author's review under their derived pseudonym", async () => {
    const svc = make(
      [review("r", { id: "ghost", profileAccess: "GHOST" }, "FRIENDS")],
      {},
    );
    const out = await list(svc);
    expect(out).toHaveLength(1);
    expect(out[0].author!.anonymized).toBe(true);
    expect(out[0].author!.username).toBe("");
    expect(out[0].author!.displayName).toMatch(/^Figurant #\d{6}$/u);
  });

  it("still hides a GHOST author's review from someone they blocked", async () => {
    const svc = make(
      [review("r", { id: "ghost", profileAccess: "GHOST" }, "PUBLIC")],
      { ghost: relation({ blockedByTarget: true }) },
    );
    expect(await list(svc)).toHaveLength(0);
  });

  it("caps a PUBLIC review to friends when the author's profile is private", async () => {
    const rows = [
      review("pub", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("priv", { id: "b", profileAccess: "PRIVATE" }, "PUBLIC"),
    ];
    const stranger = make(rows, { a: relation({}), b: relation({}) });
    expect((await list(stranger)).map((r) => r.id)).toEqual(["pub"]);
    const follower = make(rows, {
      a: relation({}),
      b: relation({ following: true }),
    });
    expect((await list(follower)).map((r) => r.id)).toEqual(["pub", "priv"]);
  });

  it("shows a FRIENDS review only to a friend", async () => {
    const rows = [review("r", { id: "a", profileAccess: "PUBLIC" }, "FRIENDS")];
    const stranger = make(rows, { a: relation({ following: true }) }); // not mutual
    expect(await list(stranger)).toHaveLength(0);
    const friend = make(rows, {
      a: relation({ following: true, followsYou: true, isFriend: true }),
    });
    expect(await list(friend)).toHaveLength(1);
  });

  it("flags reviews written by a friend, never a pseudonymous one", async () => {
    const rows = [
      review("mine", { id: VIEWER, profileAccess: "PUBLIC" }, "PUBLIC"),
      review("friend", { id: "a", profileAccess: "PUBLIC" }, "FRIENDS"),
      review("stranger", { id: "b", profileAccess: "PUBLIC" }, "PUBLIC"),
      review("ghost", { id: "g", profileAccess: "GHOST" }, "PUBLIC"),
    ];
    const svc = make(rows, {
      a: relation({ following: true, followsYou: true, isFriend: true }),
      g: relation({ isFriend: true }),
    });
    const out = await list(svc);
    expect(Object.fromEntries(out.map((r) => [r.id, r.byFriend]))).toEqual({
      friend: true,
      stranger: false,
      ghost: false,
    });
  });

  it("exposes the author's spoiler tag", async () => {
    const row = {
      ...review("r", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC"),
      spoilerTag: true,
    };
    const svc = make([row], {});
    const [out] = await list(svc);
    expect(out.spoilerTag).toBe(true);
  });

  it("omits reviews when either side blocks", async () => {
    const rows = [review("r", { id: "a", profileAccess: "PUBLIC" }, "PUBLIC")];
    const svc = make(rows, { a: relation({ blockedByTarget: true }) });
    expect(await list(svc)).toHaveLength(0);
  });
});

describe("ReviewService.senderRatings", () => {
  const friend = (id: string, profileAccess: string) => ({ id, profileAccess });
  const sentBy = (userId: string) => ({
    userId,
    targetType: "MEDIA",
    targetId: "m1",
  });
  const isFriend = relation({ isFriend: true, following: true });

  it("gives the sender's rating through a review the viewer may see", async () => {
    const svc = make([review("r1", friend("alice", "PRIVATE"), "FRIENDS")], {
      alice: isFriend,
    });

    expect([...(await svc.senderRatings(VIEWER, [sentBy("alice")]))]).toEqual([
      ["alice:MEDIA:m1", 8],
    ]);
  });

  it("keeps quiet about a review reserved to friends, or signed with a pseudonym", async () => {
    const svc = make(
      [
        review("r1", friend("stranger", "PRIVATE"), "FRIENDS"),
        review("r2", friend("ghost", "GHOST"), "PUBLIC"),
      ],
      { stranger: relation({}), ghost: isFriend },
    );

    const ratings = await svc.senderRatings(VIEWER, [
      sentBy("stranger"),
      sentBy("ghost"),
    ]);
    expect(ratings.size).toBe(0);
  });

  it("asks nothing when no work was sent", async () => {
    const svc = make([], {});

    expect((await svc.senderRatings(VIEWER, [])).size).toBe(0);
  });
});

describe("ReviewService.summaryForTarget", () => {
  it("adds up the visible reviews, the viewer's own included", async () => {
    const rows = [
      {
        ...review("mine", { id: VIEWER, profileAccess: "PUBLIC" }, "PUBLIC"),
        rating: 6,
      },
      {
        ...review("friend", { id: "a", profileAccess: "PUBLIC" }, "FRIENDS"),
        rating: 9,
      },
      {
        ...review("ghost", { id: "g", profileAccess: "GHOST" }, "PUBLIC"),
        rating: 7,
      },
      {
        ...review("hidden", { id: "b", profileAccess: "PUBLIC" }, "FRIENDS"),
        rating: 1,
      },
    ];
    const svc = make(rows, {
      a: relation({ following: true, followsYou: true, isFriend: true }),
      g: relation({ isFriend: true }),
    });

    const summary = await svc.summaryForTarget(VIEWER, "MEDIA" as never, "m1");

    expect(summary).toMatchObject({
      count: 3,
      othersCount: 2,
      average: (6 + 9 + 7) / 3,
      friendsAverage: 9,
    });
    expect(summary.distribution[6]).toBe(1);
    expect(summary.distribution[1]).toBe(0);
  });
});

function makeForWrite(
  existing: { rating: number; text: string | null } | null,
  targetExists = true,
) {
  // What every reviewable model answers: a series with no release date, so
  // never refused as unreleased, or nothing when the target doesn't exist.
  const work = targetExists
    ? { id: "m1", type: "SERIES", releaseDate: null }
    : null;
  const row = {
    id: "r1",
    rating: 8,
    text: null,
    visibility: "FRIENDS",
    spoilerTag: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const upsert = vi.fn().mockResolvedValue(row);
  const revisionCreate = vi.fn().mockResolvedValue({});
  const prisma = {
    mediaItem: {
      findUnique: vi.fn().mockResolvedValue(work),
      findMany: vi.fn().mockResolvedValue([]),
    },
    gameItem: {
      findUnique: vi.fn().mockResolvedValue(work),
      findMany: vi.fn().mockResolvedValue([]),
    },
    bookItem: { findUnique: vi.fn().mockResolvedValue(work) },
    musicItem: { findUnique: vi.fn().mockResolvedValue(work) },
    review: {
      findUnique: vi
        .fn()
        .mockResolvedValue(existing ? { id: "r1", ...existing } : null),
      upsert,
      update: vi.fn().mockResolvedValue(row),
      create: vi.fn().mockResolvedValue(row),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    reviewRevision: { create: revisionCreate },
    reviewVote: {
      groupBy: vi.fn().mockResolvedValue([]),
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "u1" }),
    },
    userPreferences: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ defaultReviewVisibility: "FRIENDS" }),
    },
    episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
    userScore: { findMany: vi.fn().mockResolvedValue([]) },
    season: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          targetExists ? { number: 3, mediaItemId: "m1" } : null,
        ),
    },
    episode: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          targetExists
            ? { number: 5, season: { number: 3, mediaItemId: "m1" } }
            : null,
        ),
    },
  } as unknown as PrismaService;
  const executeRaw = vi.fn().mockResolvedValue(1);
  Object.assign(prisma, {
    $executeRaw: executeRaw,
    $transaction: vi.fn((fn: (tx: PrismaService) => unknown) => fn(prisma)),
  });
  const activity = { emit: vi.fn() } as unknown as ActivityService;
  const visibility = {} as unknown as VisibilityService;
  const xp = stubXp();
  const achievements = stubAchievements();
  const dependencies = [
    prisma,
    visibility,
    xp,
    CONFIG,
    achievements,
    new ReviewPublisherService(prisma, activity, xp),
  ] as const;
  const svc = new ReviewService(...dependencies);
  const ratings = new RatingService(...dependencies);
  return {
    svc,
    ratings,
    prisma,
    revisionCreate,
    upsert,
    xp,
    achievements,
    activity,
    executeRaw,
  };
}

// Two saves at once both read "no review yet": each recorded a revision and
// a feed event for the same creation (audit 2026-11-17, BUG-68).
describe("ReviewService.upsert — concurrent saves", () => {
  it("reads and writes the review under a lock on its author and target", async () => {
    const { svc, prisma, executeRaw, upsert } = makeForWrite(null);

    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });

    expect(prisma.$transaction).toHaveBeenCalled();
    const lockedAt = executeRaw.mock.invocationCallOrder[0];
    expect(lockedAt).toBeLessThan(
      (prisma.review.findUnique as Mock).mock.invocationCallOrder[0],
    );
    expect(lockedAt).toBeLessThan(upsert.mock.invocationCallOrder[0]);
  });
});

// Nothing checked the target: any targetId made a review that polluted the
// author's list, the export and moderation (audit 2026-11-17, BUG-67).
describe("ReviewService.upsert — target", () => {
  it.each(["MEDIA", "SEASON", "EPISODE", "GAME", "BOOK", "MUSIC"])(
    "answers 404 for a %s that doesn't exist, writing nothing",
    async (targetType) => {
      const { svc, upsert } = makeForWrite(null, false);

      await expect(
        svc.upsert("u1", targetType as never, "nope", {
          rating: 8,
          text: null,
        }),
      ).rejects.toMatchObject({ code: "reviews.target_not_found" });
      expect(upsert).not.toHaveBeenCalled();
    },
  );
});

describe("ReviewService.upsert — spoiler tag", () => {
  it("stores the spoiler tag on create and update", async () => {
    const { svc, upsert } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: "Paul drinks the Water of Life",
      spoilerTag: true,
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ spoilerTag: true }),
        update: expect.objectContaining({ spoilerTag: true }),
      }),
    );
  });

  it("defaults to untagged on create and leaves an existing tag alone when omitted", async () => {
    const { svc, upsert } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8 });
    const args = upsert.mock.calls[0][0];
    expect(args.create.spoilerTag).toBe(false);
    expect(args.update.spoilerTag).toBeUndefined();
  });

  it("doesn't snapshot a revision when only the spoiler tag changed", async () => {
    const { svc, revisionCreate } = makeForWrite({ rating: 8, text: "hey" });
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: "hey",
      spoilerTag: true,
    });
    expect(revisionCreate).not.toHaveBeenCalled();
  });
});

describe("ReviewService.upsert — feed and XP", () => {
  it("posts to the feed and credits XP when the rating or text changed", async () => {
    const { svc, activity, xp } = makeForWrite({ rating: 6, text: null });
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(activity.emit).toHaveBeenCalledTimes(1);
    expect(xp.award).toHaveBeenCalled();
  });

  it("links the feed entry to its review", async () => {
    const { svc, activity } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(activity.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        targetType: "MEDIA",
        targetId: "m1",
        level: "WORK",
        homeFeed: true,
        sourceType: "Review",
        sourceId: "r1",
      }),
    );
  });

  it("records a season review against its show", async () => {
    // The feed only snapshots catalogue works: pointed at the season itself,
    // the entry was silently never written.
    const { svc, activity } = makeForWrite(null);
    await svc.upsert("u1", "SEASON" as never, "s3", { rating: 7, text: null });
    expect(activity.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        targetType: "MEDIA",
        targetId: "m1",
        level: "SEASON",
        homeFeed: false,
        data: { rating: 7, seasonNumber: 3 },
      }),
    );
  });

  it("records an episode review against its show", async () => {
    const { svc, activity } = makeForWrite(null);
    await svc.upsert("u1", "EPISODE" as never, "e5", { rating: 9, text: null });
    expect(activity.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        targetType: "MEDIA",
        targetId: "m1",
        level: "EPISODE",
        data: { rating: 9, seasonNumber: 3, episodeNumber: 5 },
      }),
    );
  });

  it("stays silent when only the audience or the spoiler tag changed", async () => {
    const { svc, activity, xp } = makeForWrite({ rating: 8, text: "hey" });
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: "hey",
      visibility: "PUBLIC",
      spoilerTag: true,
    });
    expect(activity.emit).not.toHaveBeenCalled();
    expect(xp.award).not.toHaveBeenCalled();
  });
});

// An import of 2 000 ratings posted 2 000 milestones to the friends' feed in a
// minute (audit 2026-11-17, BUG-40).
describe("ReviewService — imported ratings", () => {
  it("upsert() keeps an imported review off the feed, XP still credited", async () => {
    const { svc, activity, xp } = makeForWrite(null);
    await svc.upsert(
      "u1",
      "MEDIA" as never,
      "m1",
      { rating: 8, text: "great" },
      { imported: true },
    );
    expect(activity.emit).not.toHaveBeenCalled();
    expect(xp.award).toHaveBeenCalledWith("u1", "WORK_RATED", "r1");
  });

  it("setRating() keeps an imported rating off the feed", async () => {
    const { ratings, activity, revisionCreate } = makeForWrite(null);
    await ratings.setRating("u1", "MEDIA" as never, "m1", 8, {
      imported: true,
    });
    expect(activity.emit).not.toHaveBeenCalled();
    expect(revisionCreate).toHaveBeenCalledTimes(1);
  });
});

describe("ReviewService.upsert — revision snapshotting", () => {
  it("creates a revision when the review is new", async () => {
    const { svc, revisionCreate } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(revisionCreate).toHaveBeenCalledTimes(1);
  });

  it("evaluates first_take on a brand-new review, not on an edit", async () => {
    const { svc: fresh, achievements: freshAchievements } = makeForWrite(null);
    await fresh.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(freshAchievements.evaluate).toHaveBeenCalledWith("u1", [
      "first_take",
    ]);

    const { svc: edited, achievements: editedAchievements } = makeForWrite({
      rating: 6,
      text: null,
    });
    await edited.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: null,
    });
    expect(editedAchievements.evaluate).not.toHaveBeenCalled();
  });

  it("creates a revision when rating or text changed", async () => {
    const { svc, revisionCreate } = makeForWrite({ rating: 6, text: null });
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(revisionCreate).toHaveBeenCalledTimes(1);
  });

  it("skips the revision when nothing changed", async () => {
    const { svc, revisionCreate } = makeForWrite({ rating: 8, text: null });
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: null,
      visibility: "PUBLIC",
    });
    expect(revisionCreate).not.toHaveBeenCalled();
  });

  it("skips the revision when only the visibility changed", async () => {
    const { svc, revisionCreate } = makeForWrite({ rating: 8, text: "hey" });
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: "hey",
      visibility: "PUBLIC",
    });
    expect(revisionCreate).not.toHaveBeenCalled();
  });
});

function makeForVoting(opts: {
  reviewOwnerId: string;
  reviewVisibility?: string;
  viewerRelation?: ViewerRelation;
  grouped?: { reviewId: string; value: string; _count: { _all: number } }[];
  existingVote?: { id: string; value: string } | null;
  upvotes?: number;
}) {
  const upsert = vi.fn().mockResolvedValue({ id: "vote-1" });
  const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
  const findUnique = vi
    .fn()
    .mockResolvedValue(
      opts.existingVote
        ? { ...opts.existingVote, review: { userId: opts.reviewOwnerId } }
        : null,
    );
  const prisma = {
    review: {
      findUnique: vi.fn().mockResolvedValue({
        userId: opts.reviewOwnerId,
        targetType: "MEDIA",
        targetId: "m1",
        visibility: opts.reviewVisibility ?? "PUBLIC",
        user: { id: opts.reviewOwnerId, profileAccess: "PUBLIC" },
      }),
    },
    reviewVote: {
      upsert,
      deleteMany,
      findUnique,
      groupBy: vi.fn().mockResolvedValue(opts.grouped ?? []),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(opts.upvotes ?? 1),
    },
    mediaItem: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const xp = stubXp();
  const achievements = stubAchievements();
  const notifications = stubNotifications();
  const visibility = {
    getRelation: vi.fn((viewerId: string, target: { id: string }) =>
      Promise.resolve(
        viewerId === target.id
          ? relation({ isSelf: true, isFriend: true })
          : (opts.viewerRelation ?? relation({})),
      ),
    ),
  } as unknown as VisibilityService;
  const reviews = new ReviewService(
    prisma,
    visibility,
    xp,
    CONFIG,
    achievements,
    new ReviewPublisherService(prisma, {} as unknown as ActivityService, xp),
  );
  const svc = new ReviewVoteService(
    prisma,
    xp,
    achievements,
    notifications,
    reviews,
  );
  return { svc, upsert, deleteMany, xp, achievements, notifications };
}

describe("ReviewVoteService.vote", () => {
  // Voting went through on a review the viewer couldn't see, which confirmed
  // it existed (audit 2026-11-17, SEC-29).
  it.each([
    ["a friends-only review of a stranger", "FRIENDS", relation({})],
    [
      "a review of someone who blocked the viewer",
      "PUBLIC",
      relation({ blockedByTarget: true }),
    ],
  ])("answers 404 on %s", async (_label, reviewVisibility, viewerRelation) => {
    const { svc, upsert } = makeForVoting({
      reviewOwnerId: "author",
      reviewVisibility,
      viewerRelation,
    });

    await expect(svc.vote("voter", "r1", "UP" as never)).rejects.toMatchObject({
      code: "reviews.not_found",
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("rejects voting on your own review", async () => {
    const { svc } = makeForVoting({ reviewOwnerId: "author" });
    await expect(svc.vote("author", "r1", "UP" as never)).rejects.toThrow(
      "You cannot vote on your own review",
    );
  });

  it("evaluates crowd_favorite/standing_ovation for the review's author on an UP vote, never on DOWN", async () => {
    const { svc, achievements } = makeForVoting({ reviewOwnerId: "author" });
    await svc.vote("voter", "r1", "UP" as never);
    expect(achievements.evaluate).toHaveBeenCalledWith("author", [
      "crowd_favorite",
      "standing_ovation",
    ]);

    const { svc: downSvc, achievements: downAchievements } = makeForVoting({
      reviewOwnerId: "author",
    });
    await downSvc.vote("voter", "r1", "DOWN" as never);
    expect(downAchievements.evaluate).not.toHaveBeenCalled();
  });

  it("tells the author once the upvotes reach the threshold", async () => {
    const { svc, notifications } = makeForVoting({
      reviewOwnerId: "author",
      upvotes: 10,
    });
    await svc.vote("voter", "r1", "UP" as never);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "author",
        type: "REVIEW_VOTES",
        body: "10 upvotes",
        dedupeKey: "review-votes:r1:10",
        data: { count: 10, workTitle: null },
      }),
    );

    const { svc: quiet, notifications: none } = makeForVoting({
      reviewOwnerId: "author",
      upvotes: 30,
    });
    await quiet.vote("voter", "r1", "UP" as never);
    expect(none.create).not.toHaveBeenCalled();
  });

  // Two upvotes landing together (9 → 11) each counted 11, neither saw
  // exactly 10, and the author was never told (audit 2026-11-17, BUG-66).
  it("still tells the author when concurrent upvotes skip past the threshold", async () => {
    const { svc, notifications } = makeForVoting({
      reviewOwnerId: "author",
      upvotes: 11,
    });
    await svc.vote("voter", "r1", "UP" as never);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        body: "10 upvotes",
        dedupeKey: "review-votes:r1:10",
      }),
    );
  });

  it("upserts the vote and returns the resulting score", async () => {
    const { svc, upsert } = makeForVoting({
      reviewOwnerId: "author",
      grouped: [
        { reviewId: "r1", value: "UP", _count: { _all: 3 } },
        { reviewId: "r1", value: "DOWN", _count: { _all: 1 } },
      ],
    });
    const result = await svc.vote("viewer", "r1", "UP" as never);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { reviewId_userId: { reviewId: "r1", userId: "viewer" } },
      }),
    );
    expect(result).toEqual({ score: 2, myVote: "UP" });
  });

  it("removes the vote on unvote", async () => {
    const { svc, deleteMany } = makeForVoting({ reviewOwnerId: "author" });
    await svc.unvote("viewer", "r1");
    expect(deleteMany).toHaveBeenCalledWith({
      where: { reviewId: "r1", userId: "viewer" },
    });
  });

  it("credits REVIEW_VOTE_RECEIVED to the review's author on UP, never the voter", async () => {
    const { svc, xp } = makeForVoting({ reviewOwnerId: "author" });
    await svc.vote("viewer", "r1", "UP" as never);
    expect(xp.award).toHaveBeenCalledWith(
      "author",
      "REVIEW_VOTE_RECEIVED",
      "vote-1",
    );
    expect(xp.award).not.toHaveBeenCalledWith(
      "viewer",
      expect.anything(),
      expect.anything(),
    );
  });

  it("never credits a DOWN vote", async () => {
    const { svc, xp } = makeForVoting({ reviewOwnerId: "author" });
    await svc.vote("viewer", "r1", "DOWN" as never);
    expect(xp.award).not.toHaveBeenCalled();
  });

  it("reclaims the credit immediately on an UP -> DOWN flip", async () => {
    const { svc, xp } = makeForVoting({
      reviewOwnerId: "author",
      existingVote: { id: "vote-1", value: "UP" },
    });
    await svc.vote("viewer", "r1", "DOWN" as never);
    expect(xp.revokeBySource).toHaveBeenCalledWith("author", "ReviewVote", [
      "vote-1",
    ]);
  });

  it("re-awards on a DOWN -> UP flip", async () => {
    const { svc, xp } = makeForVoting({
      reviewOwnerId: "author",
      existingVote: { id: "vote-1", value: "DOWN" },
    });
    await svc.vote("viewer", "r1", "UP" as never);
    expect(xp.award).toHaveBeenCalledWith(
      "author",
      "REVIEW_VOTE_RECEIVED",
      "vote-1",
    );
  });

  it("revokes the credit on unvote, only if the removed vote was UP", async () => {
    const { svc, xp } = makeForVoting({
      reviewOwnerId: "author",
      existingVote: { id: "vote-1", value: "UP" },
    });
    await svc.unvote("viewer", "r1");
    expect(xp.revokeBySource).toHaveBeenCalledWith("author", "ReviewVote", [
      "vote-1",
    ]);
  });

  it("does not attempt a revoke on unvote when the removed vote was DOWN", async () => {
    const { svc, xp } = makeForVoting({
      reviewOwnerId: "author",
      existingVote: { id: "vote-1", value: "DOWN" },
    });
    await svc.unvote("viewer", "r1");
    expect(xp.revokeBySource).not.toHaveBeenCalled();
  });
});

describe("RatingService.setRating — revision snapshotting", () => {
  it("skips the revision when the rating is unchanged", async () => {
    const { ratings, revisionCreate } = makeForWrite({ rating: 8, text: null });
    await ratings.setRating("u1", "MEDIA" as never, "m1", 8);
    expect(revisionCreate).not.toHaveBeenCalled();
  });

  it("creates a revision when the rating changed", async () => {
    const { ratings, revisionCreate } = makeForWrite({ rating: 6, text: null });
    await ratings.setRating("u1", "MEDIA" as never, "m1", 8);
    expect(revisionCreate).toHaveBeenCalledTimes(1);
  });

  it("falls back to updating the review a concurrent rating created first", async () => {
    const { ratings, prisma, revisionCreate } = makeForWrite(null);
    (prisma.review.findUnique as Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: "r1", rating: 6, text: null });
    (prisma.review.create as Mock).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    await ratings.setRating("u1", "MEDIA" as never, "m1", 8);

    expect(prisma.review.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { rating: 8 } }),
    );
    expect(revisionCreate).toHaveBeenCalledTimes(1);
  });
});

const LONG_TEXT = Array.from({ length: 45 }, () => "word").join(" "); // >= 40
const VERY_LONG_TEXT = Array.from({ length: 160 }, () => "word").join(" "); // >= 150

describe("ReviewService — WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED", () => {
  it("upsert() always awards WORK_RATED, plus REVIEW_WRITTEN/REVIEW_DETAILED once their word thresholds are crossed", async () => {
    const { svc, xp } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: VERY_LONG_TEXT,
    });
    expect(xp.award).toHaveBeenCalledWith("u1", "WORK_RATED", "r1");
    expect(xp.award).toHaveBeenCalledWith("u1", "REVIEW_WRITTEN", "r1");
    expect(xp.award).toHaveBeenCalledWith("u1", "REVIEW_DETAILED", "r1");
  });

  it("upsert() awards only REVIEW_WRITTEN, not REVIEW_DETAILED, between 40 and 150 words", async () => {
    const { svc, xp } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", {
      rating: 8,
      text: LONG_TEXT,
    });
    expect(xp.award).toHaveBeenCalledWith("u1", "REVIEW_WRITTEN", "r1");
    expect(xp.award).not.toHaveBeenCalledWith("u1", "REVIEW_DETAILED", "r1");
  });

  it("upsert() awards neither text-length reason for a rating-only review", async () => {
    const { svc, xp } = makeForWrite(null);
    await svc.upsert("u1", "MEDIA" as never, "m1", { rating: 8, text: null });
    expect(xp.award).toHaveBeenCalledWith("u1", "WORK_RATED", "r1");
    expect(xp.award).not.toHaveBeenCalledWith("u1", "REVIEW_WRITTEN", "r1");
  });

  it("setRating() also awards WORK_RATED using the review's existing text", async () => {
    const { ratings, xp } = makeForWrite({ rating: 6, text: VERY_LONG_TEXT });
    await ratings.setRating("u1", "MEDIA" as never, "m1", 8);
    expect(xp.award).toHaveBeenCalledWith("u1", "WORK_RATED", "r1");
    expect(xp.award).toHaveBeenCalledWith("u1", "REVIEW_DETAILED", "r1");
  });
});

describe("ReviewService — structural review deletion revokes XP", () => {
  it("setRating(null) revokes every reason for the review", async () => {
    const { ratings, xp } = makeForWrite({ rating: 8, text: VERY_LONG_TEXT });
    await ratings.setRating("u1", "MEDIA" as never, "m1", null);
    expect(xp.revokeBySource).toHaveBeenCalledWith("u1", "Review", ["r1"]);
  });

  it("remove() revokes every reason for the review", async () => {
    const { svc, xp } = makeForWrite({ rating: 8, text: VERY_LONG_TEXT });
    await svc.remove("u1", "MEDIA" as never, "m1");
    expect(xp.revokeBySource).toHaveBeenCalledWith("u1", "Review", ["r1"]);
  });

  it("removeMany() revokes every reason for each deleted review", async () => {
    const { svc, xp } = makeForWrite({ rating: 8, text: VERY_LONG_TEXT });
    await svc.removeMany("u1", ["r1", "r2"]);
    expect(xp.revokeBySource).toHaveBeenCalledWith("u1", "Review", [
      "r1",
      "r2",
    ]);
  });
});

describe("ReviewService.adminRemove", () => {
  it("deletes the review and revokes XP on the caller's transaction", async () => {
    const xp = stubXp();
    const tx = {
      review: {
        findUnique: vi.fn().mockResolvedValue({
          id: "rev1",
          userId: "author1",
          rating: 2,
          text: "hors sujet",
        }),
        delete: vi.fn(),
      },
    } as unknown as Prisma.TransactionClient;
    const prisma = {
      review: { findUnique: vi.fn(), delete: vi.fn() },
    } as unknown as PrismaService;
    const svc = new ReviewService(
      prisma,
      {} as VisibilityService,
      xp,
      CONFIG,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        xp,
      ),
    );

    await svc.adminRemove("rev1", tx);

    expect(tx.review.delete).toHaveBeenCalledWith({ where: { id: "rev1" } });
    expect(prisma.review.delete).not.toHaveBeenCalled();
    expect(xp.revokeBySource).toHaveBeenCalledWith(
      "author1",
      "Review",
      ["rev1"],
      tx,
    );
  });

  it("deletes the review, revokes its XP and returns what the notice needs", async () => {
    const deleteFn = vi.fn().mockResolvedValue({});
    const xp = stubXp();
    const prisma = {
      review: {
        findUnique: vi.fn().mockResolvedValue({
          id: "rev1",
          userId: "author1",
          rating: 2,
          text: "hors sujet",
        }),
        delete: deleteFn,
      },
    } as unknown as PrismaService;
    const svc = new ReviewService(
      prisma,
      {} as VisibilityService,
      xp,
      CONFIG,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        xp,
      ),
    );

    await expect(svc.adminRemove("rev1")).resolves.toEqual({
      authorId: "author1",
      rating: 2,
      text: "hors sujet",
    });
    expect(deleteFn).toHaveBeenCalledWith({ where: { id: "rev1" } });
    expect(xp.revokeBySource).toHaveBeenCalledWith(
      "author1",
      "Review",
      ["rev1"],
      undefined,
    );
  });

  it("404s when the review is already gone", async () => {
    const xp = stubXp();
    const prisma = {
      review: { findUnique: vi.fn().mockResolvedValue(null), delete: vi.fn() },
    } as unknown as PrismaService;
    const svc = new ReviewService(
      prisma,
      {} as VisibilityService,
      xp,
      CONFIG,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        xp,
      ),
    );

    await expect(svc.adminRemove("missing")).rejects.toThrow();
  });
});

describe("ReviewService.listMine — target links", () => {
  it("links every domain's work under /app", async () => {
    const row = (targetType: string, targetId: string) => ({
      id: `r-${targetId}`,
      userId: VIEWER,
      targetType,
      targetId,
      rating: 8,
      text: null,
      visibility: "PUBLIC",
      spoilerTag: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const item = (id: string, sourceId: string, source: string) => ({
      id,
      title: id,
      coverUrl: null,
      canonicalSource: source,
      externalIds: [{ source, externalId: sourceId }],
    });
    const prisma = {
      review: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            row("MEDIA", "m1"),
            row("GAME", "g1"),
            row("BOOK", "b1"),
            row("MUSIC", "a1"),
          ]),
      },
      reviewVote: {
        groupBy: vi.fn().mockResolvedValue([]),
        findMany: vi.fn().mockResolvedValue([]),
      },
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: VIEWER,
          username: VIEWER,
          displayName: VIEWER,
          avatarUrl: null,
          preferences: { hideProgression: false },
        }),
      },
      userScore: { findMany: vi.fn().mockResolvedValue([]) },
      mediaItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            ...item("m1", "550", "TMDB"),
            coverUrl: null,
            type: "MOVIE",
          },
        ]),
      },
      gameItem: {
        findMany: vi.fn().mockResolvedValue([item("g1", "1942", "IGDB")]),
      },
      bookItem: {
        findMany: vi
          .fn()
          .mockResolvedValue([item("b1", "OL1W", "OPEN_LIBRARY")]),
      },
      musicItem: {
        findMany: vi
          .fn()
          .mockResolvedValue([item("a1", "mbid-1", "MUSICBRAINZ")]),
      },
    } as unknown as PrismaService;
    const svc = new ReviewService(
      prisma,
      {} as VisibilityService,
      stubXp(),
      CONFIG,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        stubXp(),
      ),
    );

    const hrefs = (await svc.listMine(VIEWER)).map((r) => r.target?.href);

    expect(hrefs).toEqual([
      "/app/media/movie/550",
      "/app/games/1942",
      "/app/books/OL1W",
      "/app/music/mbid-1",
    ]);
  });

  it("resolves a season or episode review to its series, with the numbers", async () => {
    const row = (targetType: string, targetId: string) => ({
      id: `r-${targetId}`,
      userId: VIEWER,
      targetType,
      targetId,
      rating: 8,
      text: null,
      visibility: "PUBLIC",
      spoilerTag: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const prisma = {
      review: {
        findMany: vi
          .fn()
          .mockResolvedValue([row("SEASON", "s1"), row("EPISODE", "e1")]),
      },
      reviewVote: {
        groupBy: vi.fn().mockResolvedValue([]),
        findMany: vi.fn().mockResolvedValue([]),
      },
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: VIEWER,
          username: VIEWER,
          displayName: VIEWER,
          avatarUrl: null,
          preferences: { hideProgression: false },
        }),
      },
      userScore: { findMany: vi.fn().mockResolvedValue([]) },
      season: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: "s1", number: 2, mediaItemId: "m1" }]),
      },
      episode: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "e1",
            number: 5,
            season: { number: 3, mediaItemId: "m1" },
          },
        ]),
      },
      mediaItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "m1",
            title: "Severance",
            coverUrl: "https://img/severance.jpg",
            type: "TV",
            canonicalSource: "TMDB",
            externalIds: [{ source: "TMDB", externalId: "95396" }],
          },
        ]),
      },
    } as unknown as PrismaService;
    const svc = new ReviewService(
      prisma,
      {} as VisibilityService,
      stubXp(),
      CONFIG,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        stubXp(),
      ),
    );

    const targets = (await svc.listMine(VIEWER)).map((r) => r.target);

    expect(targets).toEqual([
      {
        title: "Severance",
        imageUrl: "https://img/severance.jpg",
        href: "/app/media/tv/95396",
        seasonNumber: 2,
      },
      {
        title: "Severance",
        imageUrl: "https://img/severance.jpg",
        href: "/app/media/tv/95396",
        seasonNumber: 3,
        episodeNumber: 5,
      },
    ]);
  });
});

describe("RatingService.communityRatings", () => {
  function makeRatings(rows: unknown[], socialEnabled: boolean) {
    const prisma = {
      review: { findMany: vi.fn().mockResolvedValue(rows) },
    } as unknown as PrismaService;
    const config = {
      get: vi.fn((key: string) =>
        key === "SOCIAL_ENABLED" ? String(socialEnabled) : undefined,
      ),
    } as unknown as ConfigService;
    const visibility = {
      getRelation: vi.fn((_v: string, target: { id: string }) =>
        Promise.resolve(
          target.id === "friend"
            ? relation({ isFriend: true, following: true, followsYou: true })
            : relation({}),
        ),
      ),
    } as unknown as VisibilityService;
    const svc = new RatingService(
      prisma,
      visibility,
      stubXp(),
      config,
      stubAchievements(),
      new ReviewPublisherService(
        prisma,
        { emit: vi.fn() } as unknown as ActivityService,
        stubXp(),
      ),
    );
    return { svc, prisma, visibility };
  }

  const row = (
    targetId: string,
    authorId: string,
    rating: number,
    visibility: string,
  ) => ({
    targetId,
    rating,
    visibility,
    user: { id: authorId, profileAccess: "PUBLIC" },
  });

  it("counts and averages only the reviews the viewer may see, with their own rating apart", async () => {
    const { svc, visibility } = makeRatings(
      [
        row("e1", VIEWER, 8, "FRIENDS"),
        row("e1", "friend", 6, "FRIENDS"),
        row("e1", "stranger", 2, "FRIENDS"),
        row("e1", "stranger", 10, "PUBLIC"),
      ],
      true,
    );

    const ratings = await svc.communityRatings(VIEWER, "EPISODE" as never, [
      "e1",
      "e2",
    ]);

    expect(ratings.get("e1")).toEqual({
      reviewCount: 3,
      reviewAverage: 8,
      myRating: 8,
    });
    expect(ratings.get("e2")).toEqual({
      reviewCount: 0,
      reviewAverage: null,
      myRating: null,
    });
    // One lookup per author and audience, not per review.
    expect(visibility.getRelation).toHaveBeenCalledTimes(3);
  });

  it("gives only the viewer's own rating when social features are off", async () => {
    const { svc, prisma } = makeRatings(
      [row("e1", VIEWER, 7, "PUBLIC")],
      false,
    );

    const ratings = await svc.communityRatings(VIEWER, "EPISODE" as never, [
      "e1",
    ]);

    expect(prisma.review.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: VIEWER }),
      }),
    );
    expect(ratings.get("e1")).toEqual({
      reviewCount: null,
      reviewAverage: null,
      myRating: 7,
    });
  });
});
