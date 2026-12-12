import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { BlockService } from "./block.service";
import type { FollowService } from "./follow.service";
import { MemberService } from "./member.service";

type User = {
  id: string;
  username: string;
  displayName: string;
  profileAccess: "PUBLIC" | "PRIVATE" | "GHOST";
  discoverable: boolean;
  suspendedUntil: Date | null;
  avatarUpdatedAt: null;
};
type Follow = {
  followerId: string;
  followeeId: string;
  status: "ACCEPTED" | "PENDING";
  createdAt: Date;
};

const user = (id: string, extra: Partial<User> = {}): User => ({
  id,
  username: id,
  displayName: id[0].toUpperCase() + id.slice(1),
  profileAccess: "PUBLIC",
  discoverable: true,
  suspendedUntil: null,
  avatarUpdatedAt: null,
  ...extra,
});
const follow = (
  followerId: string,
  followeeId: string,
  status: Follow["status"] = "ACCEPTED",
  createdAt = new Date("2026-03-01"),
): Follow => ({ followerId, followeeId, status, createdAt });
const friends = (a: string, b: string) => [follow(a, b), follow(b, a)];

// Just enough of Prisma's `where` to run the service's real filters.
function matchValue(value: unknown, cond: unknown): boolean {
  if (cond === undefined) return true;

  if (cond === null || typeof cond !== "object" || cond instanceof Date) {
    return value === cond;
  }

  const c = cond as Record<string, unknown>;
  if ("in" in c) return (c.in as unknown[]).includes(value);
  if ("notIn" in c) return !(c.notIn as unknown[]).includes(value);
  if ("not" in c) return value !== c.not;
  if ("lte" in c) return value !== null && (value as Date) <= (c.lte as Date);

  if ("contains" in c) {
    return String(value)
      .toLowerCase()
      .includes(String(c.contains).toLowerCase());
  }

  throw new Error(`unsupported condition ${JSON.stringify(cond)}`);
}

function matches(
  row: Record<string, unknown>,
  where: Record<string, unknown>,
): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "AND") {
      return (cond as Record<string, unknown>[]).every((w) => matches(row, w));
    }

    if (key === "OR") {
      return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    }

    return matchValue(row[key], cond);
  });
}

function make(users: User[], follows: Follow[], blocked: string[] = []) {
  const byId = new Map(users.map((u) => [u.id, u]));
  const prisma = {
    user: {
      findMany: vi.fn(({ where, take }) =>
        Promise.resolve(
          users
            .filter((u) => matches(u, where))
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .slice(0, take),
        ),
      ),
    },
    follow: {
      findMany: vi.fn(({ where, select }) =>
        Promise.resolve(
          follows
            .filter((f) => matches(f, where))
            .map((f) =>
              select?.followee ? { ...f, followee: byId.get(f.followeeId) } : f,
            ),
        ),
      ),
    },
  } as unknown as PrismaService;

  const followService = {
    // The rule of FollowService.listFriendIds, over the same rows.
    listFriendIds: (viewerId: string) =>
      Promise.resolve(
        follows
          .filter((f) => f.followerId === viewerId && f.status === "ACCEPTED")
          .filter((f) => {
            const target = byId.get(f.followeeId)!;
            if (target.profileAccess === "GHOST") return false;
            if (target.profileAccess === "PRIVATE") return true;
            return follows.some(
              (b) =>
                b.followerId === f.followeeId &&
                b.followeeId === viewerId &&
                b.status === "ACCEPTED",
            );
          })
          .map((f) => f.followeeId),
      ),
  } as unknown as FollowService;
  const blocks = {
    blockedEitherWayIds: (_: string, ids: string[]) =>
      Promise.resolve(new Set(ids.filter((id) => blocked.includes(id)))),
  } as unknown as BlockService;

  return new MemberService(prisma, followService, blocks);
}

const ME = "me";

describe("MemberService.search", () => {
  it("never finds a Figurant, a suspended or blocked account, or the viewer", async () => {
    const service = make(
      [
        user(ME, { displayName: "Julien Me" }),
        user("julie"),
        user("jules", { profileAccess: "GHOST" }),
        user("juliette", { suspendedUntil: new Date("2999-01-01") }),
        user("julia"),
      ],
      [],
      ["julia"],
    );

    const found = await service.search(ME, "jul");

    expect(found.map((m) => m.id)).toEqual(["julie"]);
  });

  it("finds an account hidden from the search only for its friends", async () => {
    const users = [user(ME), user("julie", { discoverable: false })];

    expect(await make(users, []).search(ME, "julie")).toEqual([]);
    expect(
      (await make(users, friends(ME, "julie")).search(ME, "julie")).map(
        (m) => m.id,
      ),
    ).toEqual(["julie"]);
  });

  it("puts friends first, then the most mutual friends", async () => {
    const service = make(
      [
        user(ME),
        user("max"),
        user("lea"),
        user("julia"),
        user("julie"),
        user("juliette"),
      ],
      [
        ...friends(ME, "max"),
        ...friends(ME, "lea"),
        ...friends(ME, "juliette"),
        ...friends("julie", "max"),
        ...friends("julie", "lea"),
      ],
    );

    const found = await service.search(ME, "@jul");

    expect(found.map((m) => m.id)).toEqual(["juliette", "julie", "julia"]);
    expect(found[1]).toMatchObject({
      mutualCount: 2,
      mutualNames: ["Lea", "Max"],
    });
  });

  it("answers nobody when no name matches", async () => {
    const service = make([user(ME), user("julie")], []);

    expect(await service.search(ME, "zzq")).toEqual([]);
  });

  it("waits for two characters", async () => {
    const service = make([user(ME), user("j")], []);

    expect(await service.search(ME, " j ")).toEqual([]);
  });
});

describe("MemberService mutual friends", () => {
  it("counts a public friend only when they follow the candidate back", async () => {
    const service = make(
      [user(ME), user("max"), user("julie")],
      [...friends(ME, "max"), follow("julie", "max")],
    );

    const [julie] = await service.search(ME, "julie");

    expect(julie.mutualCount).toBe(0);
  });

  it("counts a private friend as soon as they accepted the candidate", async () => {
    const service = make(
      [user(ME), user("max", { profileAccess: "PRIVATE" }), user("julie")],
      [follow(ME, "max"), follow("julie", "max")],
    );

    const [julie] = await service.search(ME, "julie");

    expect(julie.mutualCount).toBe(1);
  });
});

describe("MemberService.suggestions", () => {
  it("suggests friends of friends not followed yet, hidden accounts left out", async () => {
    const service = make(
      [
        user(ME),
        user("max"),
        user("julie"),
        user("nadia", { discoverable: false }),
        user("asked"),
      ],
      [
        ...friends(ME, "max"),
        ...friends("julie", "max"),
        ...friends("nadia", "max"),
        ...friends("asked", "max"),
        follow(ME, "asked", "PENDING"),
      ],
    );

    const { friendsOfFriends } = await service.suggestions(ME);

    expect(friendsOfFriends.map((m) => m.id)).toEqual(["julie"]);
    expect(friendsOfFriends[0].mutualNames).toEqual(["Max"]);
  });

  it("ranks the suggestions by mutual friends", async () => {
    const service = make(
      [user(ME), user("max"), user("lea"), user("anna"), user("zoe")],
      [
        ...friends(ME, "max"),
        ...friends(ME, "lea"),
        ...friends("anna", "max"),
        ...friends("zoe", "max"),
        ...friends("zoe", "lea"),
      ],
    );

    const { friendsOfFriends } = await service.suggestions(ME);

    expect(friendsOfFriends.map((m) => m.id)).toEqual(["zoe", "anna"]);
  });

  it("lists followers not followed back, newest first", async () => {
    const service = make(
      [user(ME), user("karim"), user("hugo"), user("max")],
      [
        follow("karim", ME, "ACCEPTED", new Date("2026-03-01")),
        follow("hugo", ME, "ACCEPTED", new Date("2026-05-01")),
        ...friends(ME, "max"),
      ],
    );

    const { followers } = await service.suggestions(ME);

    expect(followers.map((m) => m.id)).toEqual(["hugo", "karim"]);
    expect(followers[0]).toMatchObject({
      followsYou: true,
      followedYouAt: "2026-05-01T00:00:00.000Z",
    });
  });
});
