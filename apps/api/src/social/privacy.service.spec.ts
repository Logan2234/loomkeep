import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "./privacy.service";
import type { VisibilityService } from "./visibility.service";

function make() {
  const userUpdate = vi.fn().mockResolvedValue(undefined);
  const followersCount = vi.fn().mockResolvedValue(3);
  const outgoingCount = vi.fn().mockResolvedValue(2);
  const listsCount = vi.fn().mockResolvedValue(1);
  const followDeleteMany = vi.fn().mockResolvedValue(undefined);
  const listUpdateMany = vi.fn().mockResolvedValue(undefined);
  const transaction = vi.fn((ops: unknown[]) => Promise.all(ops));

  const prisma = {
    user: {
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({ profileAccess: "PRIVATE" }),
      update: userUpdate,
    },
    follow: {
      count: vi
        .fn()
        .mockImplementation(({ where }: { where: Record<string, unknown> }) =>
          "followeeId" in where ? followersCount() : outgoingCount(),
        ),
      deleteMany: followDeleteMany,
    },
    list: {
      count: listsCount,
      updateMany: listUpdateMany,
    },
    visibilitySetting: { upsert: vi.fn() },
    $transaction: transaction,
  } as unknown as PrismaService;

  const visibility = {
    getSettingsMap: vi.fn().mockResolvedValue(new Map()),
    audienceFor: vi.fn().mockReturnValue("FRIENDS"),
  } as unknown as VisibilityService;

  return {
    svc: new PrivacyService(prisma, visibility),
    transaction,
    followDeleteMany,
    listUpdateMany,
    userUpdate,
  };
}

describe("PrivacyService.previewGhostSwitch", () => {
  it("returns the live counts of what a switch would affect", async () => {
    const { svc } = make();
    const impact = await svc.previewGhostSwitch("u1");
    expect(impact).toEqual({
      followersToRemove: 3,
      outgoingFollowsToCancel: 2,
      listsToDowngrade: 1,
    });
  });
});

describe("PrivacyService.updateSettings — Figurant switch cleanup", () => {
  it("cleans up follows/lists atomically when switching to GHOST", async () => {
    const { svc, transaction, followDeleteMany, listUpdateMany, userUpdate } =
      make();
    await svc.updateSettings("u1", { profileAccess: "GHOST" as never });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { profileAccess: "GHOST" } }),
    );
    expect(followDeleteMany).toHaveBeenCalledWith({
      where: { followeeId: "u1" },
    });
    expect(followDeleteMany).toHaveBeenCalledWith({
      where: {
        followerId: "u1",
        followee: { profileAccess: { not: "PUBLIC" } },
      },
    });
    expect(listUpdateMany).toHaveBeenCalledWith({
      where: { userId: "u1", visibility: { not: "PRIVATE" } },
      data: { visibility: "PRIVATE" },
    });
  });

  it("does not run the cleanup when switching to a non-GHOST access", async () => {
    const { svc, followDeleteMany, listUpdateMany } = make();
    await svc.updateSettings("u1", { profileAccess: "PUBLIC" as never });
    expect(followDeleteMany).not.toHaveBeenCalled();
    expect(listUpdateMany).not.toHaveBeenCalled();
  });
});

describe("PrivacyService.updateSettings — member search", () => {
  it("saves whether the member search finds the account", async () => {
    const { svc, userUpdate } = make();

    await svc.updateSettings("u1", { discoverable: false });

    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { discoverable: false },
    });
  });
});

describe("PrivacyService.getSettings — profile preview audiences", () => {
  function setup(options: {
    access: "PUBLIC" | "PRIVATE" | "GHOST";
    audience?: "PUBLIC" | "FRIENDS";
    friendsLists?: number;
    friendsReviews?: number;
  }) {
    const prisma = {
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          profileAccess: options.access,
          enabledDomains: ["MEDIA", "GAMES"],
        }),
      },
      list: { count: vi.fn().mockResolvedValue(options.friendsLists ?? 0) },
      review: {
        count: vi.fn().mockResolvedValue(options.friendsReviews ?? 0),
      },
    } as unknown as PrismaService;
    const visibility = {
      getSettingsMap: vi.fn().mockResolvedValue(new Map()),
      audienceFor: vi.fn((_map: unknown, domain: string) =>
        // A domain the user turned off keeps the FRIENDS default: it never
        // shows on the profile, so it must not count.
        domain === "BOOKS" ? "FRIENDS" : (options.audience ?? "PUBLIC"),
      ),
    } as unknown as VisibilityService;
    return new PrivacyService(prisma, visibility);
  }

  it("offers no preview to a Figurant, whom nobody sees", async () => {
    const settings = await setup({ access: "GHOST" }).getSettings("u1");
    expect(settings.previewAudiences).toEqual([]);
  });

  it("offers a stranger and a friend on a private profile", async () => {
    const settings = await setup({ access: "PRIVATE" }).getSettings("u1");
    expect(settings.previewAudiences).toEqual(["STRANGER", "FRIEND"]);
  });

  it("offers only a stranger on a public profile with nothing kept for friends", async () => {
    const settings = await setup({ access: "PUBLIC" }).getSettings("u1");
    expect(settings.previewAudiences).toEqual(["STRANGER"]);
  });

  it("offers a friend too once a shown domain, a list or a review is kept for friends", async () => {
    for (const options of [
      { audience: "FRIENDS" as const },
      { friendsLists: 1 },
      { friendsReviews: 2 },
    ]) {
      const settings = await setup({
        access: "PUBLIC",
        ...options,
      }).getSettings("u1");
      expect(settings.previewAudiences).toEqual(["STRANGER", "FRIEND"]);
    }
  });
});
