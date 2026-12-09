import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { GameEntryAddonService } from "./game-entry-addon.service";

describe("GameEntryAddonService", () => {
  const prisma = {
    gameEntry: { findUnique: vi.fn() },
    gameEntryAddon: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  let service: GameEntryAddonService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.gameEntry.findUnique.mockResolvedValue({ userId: "user-1" });
    service = new GameEntryAddonService(prisma as unknown as PrismaService);
  });

  it("marks an add-on owned, keeping its name for the export", async () => {
    prisma.gameEntryAddon.upsert.mockResolvedValue({
      sourceId: "13166",
      finished: true,
    });

    await expect(
      service.set("user-1", "entry-1", "13166", {
        title: "Blood and Wine",
        finished: true,
      }),
    ).resolves.toEqual({ sourceId: "13166", finished: true });
    expect(prisma.gameEntryAddon.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          gameEntryId_sourceId: { gameEntryId: "entry-1", sourceId: "13166" },
        },
        create: {
          gameEntryId: "entry-1",
          sourceId: "13166",
          title: "Blood and Wine",
          finished: true,
        },
      }),
    );
  });

  it("forgets an add-on the player no longer owns", async () => {
    await service.remove("user-1", "entry-1", "13166");

    expect(prisma.gameEntryAddon.deleteMany).toHaveBeenCalledWith({
      where: { gameEntryId: "entry-1", sourceId: "13166" },
    });
  });

  it("refuses another player's entry", async () => {
    prisma.gameEntry.findUnique.mockResolvedValue({ userId: "someone-else" });

    await expect(service.list("user-1", "entry-1")).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.set("user-1", "entry-1", "13166", {
        title: "Blood and Wine",
        finished: false,
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.gameEntryAddon.upsert).not.toHaveBeenCalled();
  });

  it("refuses an id IGDB can't have", async () => {
    await expect(
      service.set("user-1", "entry-1", "../1", {
        title: "Blood and Wine",
        finished: false,
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.gameEntryAddon.upsert).not.toHaveBeenCalled();
  });
});
