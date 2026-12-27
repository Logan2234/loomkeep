import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { ActivityService } from "../social/activity.service";
import type { VisibilityService } from "../social/visibility.service";
import type { ViewerRelation } from "../social/visibility.util";
import { stubAchievements, stubXp } from "../test-utils/stubs";
import { ReviewPublisherService } from "./review-publisher.service";
import { ReviewService } from "./review.service";

vi.mock("./review-target.mapper", () => ({
  resolveTargetSummaries: vi.fn(async () => new Map()),
}));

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
    text: "Plus lente, plus ambitieuse.",
    visibility,
    spoilerTag: false,
    user: author,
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

function make(
  rows: unknown[],
  relations: Record<string, ViewerRelation>,
): ReviewService {
  const prisma = {
    review: { findMany: vi.fn().mockResolvedValue(rows) },
  } as unknown as PrismaService;
  const visibility = {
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

async function cardIds(
  rows: ReturnType<typeof review>[],
  relations: Record<string, ViewerRelation> = {},
  senderId = "forwarder",
): Promise<string[]> {
  const svc = make(rows, relations);
  const cards = await svc.messageCards(
    VIEWER,
    rows.map((row) => ({ reviewId: row.id, senderId })),
  );
  return [...cards.keys()];
}

describe("ReviewService.messageCards", () => {
  const friendsOnly = review(
    "r1",
    { id: "alice", profileAccess: "PRIVATE" },
    "FRIENDS",
  );

  it("leaves out a friends-only review from someone who isn't its author's friend", async () => {
    expect(await cardIds([friendsOnly], { alice: relation({}) })).toEqual([]);
  });

  it("shows a review its author sent, whatever its audience", async () => {
    expect(await cardIds([friendsOnly], {}, "alice")).toEqual(["r1"]);
  });

  it("leaves out a review its author sent before blocking the viewer", async () => {
    const blocked = { alice: relation({ blockedByTarget: true }) };
    expect(await cardIds([friendsOnly], blocked, "alice")).toEqual([]);
  });

  it("leaves out a review whose author has blocked the viewer", async () => {
    const publicReview = review(
      "r2",
      { id: "alice", profileAccess: "PUBLIC" },
      "PUBLIC",
    );
    expect(
      await cardIds([publicReview], {
        alice: relation({ blockedByTarget: true }),
      }),
    ).toEqual([]);
  });

  it("shows a friends-only review to the author's friend", async () => {
    expect(
      await cardIds([friendsOnly], {
        alice: relation({ isFriend: true, following: true }),
      }),
    ).toEqual(["r1"]);
  });

  it("shows a public review to anyone", async () => {
    const publicReview = review(
      "r2",
      { id: "alice", profileAccess: "PUBLIC" },
      "PUBLIC",
    );
    expect(await cardIds([publicReview])).toEqual(["r2"]);
  });

  it("shows the viewer their own review, whatever its audience", async () => {
    const mine = review(
      "r3",
      { id: VIEWER, profileAccess: "PRIVATE" },
      "FRIENDS",
    );
    expect(await cardIds([mine])).toEqual(["r3"]);
  });
});
