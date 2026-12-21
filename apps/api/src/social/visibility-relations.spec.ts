import { ProfileAccess, ProfilePreviewAudience } from "@loomkeep/shared/enums";
import { vi } from "vitest";
import { runInRequestContext } from "../common/request-context";
import type { PrismaService } from "../prisma/prisma.service";
import type { BlockService } from "./block.service";
import { VisibilityService } from "./visibility.service";

const VIEWER = "viewer";

interface Follow {
  followerId: string;
  followeeId: string;
  status: "ACCEPTED" | "PENDING";
}
interface Block {
  blockerId: string;
  blockedId: string;
}

/** One set of rows, answered both the way getRelation and getRelations ask. */
function make(rows: { follows: Follow[]; blocks: Block[]; admin?: boolean }) {
  const prisma = {
    follow: {
      findUnique: vi.fn(
        ({
          where: { followerId_followeeId: key },
        }: {
          where: { followerId_followeeId: Omit<Follow, "status"> };
        }) =>
          Promise.resolve(
            rows.follows.find(
              (f) =>
                f.followerId === key.followerId &&
                f.followeeId === key.followeeId,
            ) ?? null,
          ),
      ),
      findMany: vi.fn(
        ({
          where,
        }: {
          where: {
            followerId: string | { in: string[] };
            followeeId: string | { in: string[] };
          };
        }) => {
          const matches = (value: string, filter: string | { in: string[] }) =>
            typeof filter === "string"
              ? value === filter
              : filter.in.includes(value);
          return Promise.resolve(
            rows.follows.filter(
              (f) =>
                matches(f.followerId, where.followerId) &&
                matches(f.followeeId, where.followeeId),
            ),
          );
        },
      ),
    },
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ role: rows.admin ? "ADMIN" : "USER" }),
    },
  } as unknown as PrismaService;
  const between = (a: string, b: string) =>
    rows.blocks.filter(
      (x) =>
        (x.blockerId === a && x.blockedId === b) ||
        (x.blockerId === b && x.blockedId === a),
    );
  const blocks = {
    findBlocksBetween: vi.fn((a: string, b: string) =>
      Promise.resolve(between(a, b)),
    ),
    findBlocksWith: vi.fn((viewer: string, ids: string[]) =>
      Promise.resolve(ids.flatMap((id) => between(viewer, id))),
    ),
  } as unknown as BlockService;
  return { service: new VisibilityService(prisma, blocks), prisma };
}

const TARGETS = [
  { id: "stranger", profileAccess: ProfileAccess.PUBLIC },
  { id: "followed", profileAccess: ProfileAccess.PUBLIC },
  { id: "mutual", profileAccess: ProfileAccess.PUBLIC },
  { id: "pending", profileAccess: ProfileAccess.PRIVATE },
  { id: "approved", profileAccess: ProfileAccess.PRIVATE },
  { id: "follower", profileAccess: ProfileAccess.PUBLIC },
  { id: "blocked", profileAccess: ProfileAccess.PUBLIC },
  { id: "blocker", profileAccess: ProfileAccess.PUBLIC },
  { id: "ghost", profileAccess: ProfileAccess.GHOST },
  { id: VIEWER, profileAccess: ProfileAccess.PUBLIC },
];

const ROWS = {
  follows: [
    { followerId: VIEWER, followeeId: "followed", status: "ACCEPTED" },
    { followerId: VIEWER, followeeId: "mutual", status: "ACCEPTED" },
    { followerId: "mutual", followeeId: VIEWER, status: "ACCEPTED" },
    { followerId: VIEWER, followeeId: "pending", status: "PENDING" },
    { followerId: VIEWER, followeeId: "approved", status: "ACCEPTED" },
    { followerId: "follower", followeeId: VIEWER, status: "ACCEPTED" },
    { followerId: VIEWER, followeeId: "blocked", status: "ACCEPTED" },
    { followerId: VIEWER, followeeId: "ghost", status: "ACCEPTED" },
    { followerId: "ghost", followeeId: VIEWER, status: "ACCEPTED" },
  ] satisfies Follow[],
  blocks: [
    { blockerId: VIEWER, blockedId: "blocked" },
    { blockerId: "blocker", blockedId: VIEWER },
  ],
};

describe("VisibilityService.getRelations", () => {
  it.each([false, true])(
    "agrees with getRelation for every kind of tie (admin viewer: %s)",
    async (admin) => {
      const { service } = make({ ...ROWS, admin });

      const batched = await service.getRelations(VIEWER, TARGETS);

      for (const target of TARGETS) {
        expect(batched.get(target.id), target.id).toEqual(
          await service.getRelation(VIEWER, target),
        );
      }
    },
  );

  it("asks once for every target, and not at all for the viewer alone", async () => {
    const { service, prisma } = make(ROWS);

    await service.getRelations(VIEWER, TARGETS);
    expect(prisma.follow.findMany).toHaveBeenCalledTimes(2);

    vi.mocked(prisma.follow.findMany).mockClear();
    await service.getRelations(VIEWER, [TARGETS.at(-1)!]);
    expect(prisma.follow.findMany).not.toHaveBeenCalled();
  });

  it("reads every relation as the previewed audience during a profile preview", async () => {
    const { service } = make(ROWS);

    const batched = await runInRequestContext(
      { profilePreview: ProfilePreviewAudience.FRIEND } as never,
      () => service.getRelations(VIEWER, TARGETS),
    );

    for (const target of TARGETS) {
      const single = await runInRequestContext(
        { profilePreview: ProfilePreviewAudience.FRIEND } as never,
        () => service.getRelation(VIEWER, target),
      );
      expect(batched.get(target.id), target.id).toEqual(single);
    }
  });
});
