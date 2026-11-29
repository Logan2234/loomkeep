import { Prisma } from "@prisma/client";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { WorkThreadService } from "./work-thread.service";

function makeService(upsert: ReturnType<typeof vi.fn>) {
  const prisma = { commentThreadRead: { upsert } };
  return new WorkThreadService(
    prisma as unknown as PrismaService,
    {} as DomainGateService,
  );
}

describe("WorkThreadService read markers", () => {
  it("answers 404 for a work that does not exist", async () => {
    // What the WorkTarget foreign key raises (docs/adr/0014-work-target-hub.md).
    const missing = new Prisma.PrismaClientKnownRequestError("fk", {
      code: "P2003",
      clientVersion: "test",
    });
    const service = makeService(vi.fn().mockRejectedValue(missing));

    await expect(
      service.setMuted("u1", "GAME", "no-such-game", true),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.markRead("u1", "GAME", "no-such-game"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("lets any other failure through", async () => {
    const service = makeService(vi.fn().mockRejectedValue(new Error("down")));

    await expect(service.setPinned("u1", "MEDIA", "m1", true)).rejects.toThrow(
      "down",
    );
  });

  it("writes the marker for an existing work", async () => {
    const upsert = vi.fn().mockResolvedValue({});
    await makeService(upsert).setMuted("u1", "MEDIA", "m1", false);

    expect(upsert).toHaveBeenCalledWith({
      where: {
        userId_targetType_targetId: {
          userId: "u1",
          targetType: "MEDIA",
          targetId: "m1",
        },
      },
      update: { mutedAt: null },
      create: {
        userId: "u1",
        targetType: "MEDIA",
        targetId: "m1",
        mutedAt: null,
      },
    });
  });
});
