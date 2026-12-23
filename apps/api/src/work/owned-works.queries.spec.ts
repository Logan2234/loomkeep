import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { ownedWorks } from "./owned-works.queries";

describe("ownedWorks", () => {
  it("asks each domain once, and only the ones asked for", async () => {
    const table = (rows: object[]) => ({
      findMany: vi.fn().mockResolvedValue(rows),
    });
    const prisma = {
      mediaEntry: table([{ mediaItemId: "m1" }]),
      gameEntry: table([]),
      bookEntry: table([]),
      musicEntry: table([]),
    };

    const owned = await ownedWorks(
      prisma as unknown as PrismaService,
      "viewer",
      [
        { targetType: "MEDIA", targetId: "m1" },
        { targetType: "MEDIA", targetId: "m1" },
        { targetType: "GAME", targetId: "g1" },
      ],
    );

    expect([...owned]).toEqual(["MEDIA:m1"]);
    expect(prisma.mediaEntry.findMany).toHaveBeenCalledWith({
      where: { userId: "viewer", mediaItemId: { in: ["m1"] } },
      select: { mediaItemId: true },
    });
    expect(prisma.gameEntry.findMany).toHaveBeenCalledOnce();
    expect(prisma.bookEntry.findMany).not.toHaveBeenCalled();
    expect(prisma.musicEntry.findMany).not.toHaveBeenCalled();
  });
});
