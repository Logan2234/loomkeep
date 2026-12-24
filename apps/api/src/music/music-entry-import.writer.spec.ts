import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { MusicEntryImportWriter } from "./music-entry-import.writer";

const day = (d: number) => new Date(Date.UTC(2025, 0, d));

function build(entry: { finishedAt: Date | null; relistens: Date[] } | null) {
  const prisma = {
    musicEntry: {
      findUnique: vi.fn().mockResolvedValue(
        entry && {
          id: "e1",
          finishedAt: entry.finishedAt,
          relistens: entry.relistens.map((finishedAt) => ({ finishedAt })),
        },
      ),
      create: vi.fn(),
      update: vi.fn((args: unknown) => ({ update: args })),
    },
    musicRelisten: {
      createMany: vi.fn((args: unknown) => ({ createMany: args })),
    },
    $transaction: vi.fn(),
  };
  const writer = new MusicEntryImportWriter(prisma as unknown as PrismaService);
  return { writer, prisma };
}

describe("MusicEntryImportWriter.addListens", () => {
  it("creates the entry with its first listen, the later ones relistens", async () => {
    const { writer, prisma } = build(null);

    expect(await writer.addListens("u1", "m1", [day(3), day(1), day(2)])).toBe(
      3,
    );

    expect(prisma.musicEntry.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        musicItemId: "m1",
        status: "LISTENED",
        finishedAt: day(1),
        relistens: { create: [{ finishedAt: day(2) }, { finishedAt: day(3) }] },
      },
    });
  });

  it("adds nothing on a re-run of the same import", async () => {
    const { writer, prisma } = build({
      finishedAt: day(1),
      relistens: [day(2)],
    });

    expect(await writer.addListens("u1", "m1", [day(1), day(2)])).toBe(0);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("adds only the new dates after the entry's own listen", async () => {
    const { writer, prisma } = build({ finishedAt: day(1), relistens: [] });

    expect(await writer.addListens("u1", "m1", [day(1), day(5)])).toBe(1);

    expect(prisma.musicEntry.update).not.toHaveBeenCalled();
    expect(prisma.musicRelisten.createMany).toHaveBeenCalledWith({
      data: [{ musicEntryId: "e1", finishedAt: day(5) }],
    });
  });

  it("makes an earlier listen the first, the entry's own a relisten", async () => {
    const { writer, prisma } = build({ finishedAt: day(5), relistens: [] });

    await writer.addListens("u1", "m1", [day(1)]);

    expect(prisma.musicEntry.update).toHaveBeenCalledWith({
      where: { id: "e1" },
      data: { finishedAt: day(1) },
    });
    expect(prisma.musicRelisten.createMany).toHaveBeenCalledWith({
      data: [{ musicEntryId: "e1", finishedAt: day(5) }],
    });
  });

  it("marks listened an album the user had not listened to yet", async () => {
    const { writer, prisma } = build({ finishedAt: null, relistens: [] });

    await writer.addListens("u1", "m1", [day(1)]);

    expect(prisma.musicEntry.update).toHaveBeenCalledWith({
      where: { id: "e1" },
      data: { finishedAt: day(1), status: "LISTENED" },
    });
  });
});
