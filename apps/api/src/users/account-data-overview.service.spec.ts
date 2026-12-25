import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { BlockService } from "../social/block.service";
import { VisibilityService } from "../social/visibility.service";
import { AccountDataOverviewService } from "./account-data-overview.service";

type Access = "PUBLIC" | "PRIVATE" | "GHOST";

function make({
  access,
  settings = [],
  reviews = [],
  lists = [],
}: {
  access: Access;
  settings?: { domain: string; facet: string; audience: string }[];
  reviews?: { visibility: string; count: number }[];
  lists?: { visibility: string; count: number }[];
}) {
  const count = (n = 0) => ({ count: vi.fn().mockResolvedValue(n) });
  const groups = (rows: { visibility: string; count: number }[]) =>
    rows.map(({ visibility, count: n }) => ({
      visibility,
      _count: { _all: n },
    }));

  const prisma = {
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ profileAccess: access }),
    },
    visibilitySetting: { findMany: vi.fn().mockResolvedValue(settings) },
    mediaEntry: count(10),
    gameEntry: count(4),
    bookEntry: count(2),
    musicEntry: count(0),
    podcastEntry: count(0),
    activityEvent: {
      groupBy: vi
        .fn()
        .mockResolvedValue([{ domain: "MEDIA", _count: { _all: 30 } }]),
    },
    review: { groupBy: vi.fn().mockResolvedValue(groups(reviews)) },
    list: {
      groupBy: vi.fn().mockResolvedValue(groups(lists)),
      count: vi.fn().mockResolvedValue(1),
    },
    comment: count(7),
    follow: count(5),
    message: count(12),
    gameSession: count(1),
    bookSession: count(1),
    sessionTimer: count(1),
    readingGoal: count(1),
    savedView: count(2),
    notification: count(9),
    userDevice: count(2),
    apiKey: count(1),
    webauthnCredential: count(0),
    listItem: count(3),
  } as unknown as PrismaService;

  const visibility = new VisibilityService(prisma, {} as BlockService);
  return new AccountDataOverviewService(prisma, visibility, {
    get: vi.fn(),
  } as unknown as ConfigService);
}

describe("AccountDataOverviewService", () => {
  it("tells members from friends with each library facet", async () => {
    const service = make({
      access: "PUBLIC",
      settings: [
        { domain: "MEDIA", facet: "LIBRARY", audience: "PUBLIC" },
        { domain: "GAMES", facet: "LIBRARY", audience: "FRIENDS" },
        { domain: "BOOKS", facet: "LIBRARY", audience: "NONE" },
      ],
    });

    const { shared } = await service.overview("u1");
    const library = Object.fromEntries(
      shared.library.map((d) => [d.domain, d]),
    );

    expect(shared.profile).toEqual({ members: "FULL", friends: "FULL" });
    expect(library.MEDIA).toMatchObject({ count: 10, members: true });
    expect(library.GAMES).toMatchObject({ members: false, friends: true });
    expect(library.BOOKS).toMatchObject({ members: false, friends: false });
    expect(shared.activity[0]).toMatchObject({ domain: "MEDIA", count: 30 });
  });

  it("counts the reviews and lists each audience reaches", async () => {
    const service = make({
      access: "PUBLIC",
      reviews: [
        { visibility: "PUBLIC", count: 3 },
        { visibility: "FRIENDS", count: 2 },
      ],
      lists: [
        { visibility: "PUBLIC", count: 1 },
        { visibility: "FRIENDS", count: 2 },
        { visibility: "PRIVATE", count: 4 },
      ],
    });

    const { shared, leaving } = await service.overview("u1");

    expect(shared.reviews).toEqual({ total: 5, members: 3, friends: 5 });
    expect(shared.lists).toEqual({ total: 7, members: 1, friends: 3 });
    expect(leaving.reviews).toBe(5);
  });

  // A private profile caps public content at friends, as on the profile.
  it("shows a private profile's strangers only its name and photo", async () => {
    const service = make({
      access: "PRIVATE",
      settings: [{ domain: "MEDIA", facet: "LIBRARY", audience: "PUBLIC" }],
      reviews: [{ visibility: "PUBLIC", count: 2 }],
    });

    const { shared } = await service.overview("u1");

    expect(shared.profile).toEqual({ members: "IDENTITY", friends: "FULL" });
    expect(shared.library[0]).toMatchObject({ members: false, friends: true });
    expect(shared.reviews).toEqual({ total: 2, members: 0, friends: 2 });
    expect(shared.connectionsMembers).toBe(false);
    expect(shared.connectionsFriends).toBe(true);
  });

  it("hides a Figurant's profile but keeps their reviews, under a pseudonym", async () => {
    const service = make({
      access: "GHOST",
      settings: [{ domain: "MEDIA", facet: "LIBRARY", audience: "PUBLIC" }],
      reviews: [{ visibility: "FRIENDS", count: 2 }],
      lists: [{ visibility: "PUBLIC", count: 1 }],
    });

    const { shared } = await service.overview("u1");

    expect(shared.profile).toEqual({ members: "NONE", friends: "NONE" });
    expect(shared.lists).toEqual({ total: 1, members: 0, friends: 0 });
    expect(shared.library[0]).toMatchObject({ members: false, friends: false });
    expect(shared.reviews).toEqual({ total: 2, members: 2, friends: 2 });
    expect(shared.pseudonymous).toBe(true);
  });

  it("sums what only the account itself sees", async () => {
    const service = make({ access: "PUBLIC" });

    const { private: own } = await service.overview("u1");

    expect(own).toEqual({
      sessions: 3,
      notes: 16,
      ownership: 16,
      goalsAndViews: 3,
      notifications: 9,
      security: 3,
    });
  });
});
