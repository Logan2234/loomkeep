import type { MusicStatus } from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * The writes an import (CSV, ListenBrainz) or the starter deck makes to MusicEntry, kept here
 * beside the music module that owns the table. No side effect runs: an
 * import earns its XP once, at the end (ImportJobService), a starter answer
 * none.
 */
export class MusicEntryImportWriter {
  constructor(private readonly prisma: PrismaService) {}

  /** An album from the file; an entry the user already has is left as it is. */
  async addAlbum(
    userId: string,
    musicItemId: string,
    album: {
      status: MusicStatus;
      notes: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
      favorite?: boolean;
    },
  ): Promise<void> {
    await this.prisma.musicEntry.upsert({
      where: { userId_musicItemId: { userId, musicItemId } },
      update: {},
      create: { userId, musicItemId, ...album },
    });
  }

  /**
   * An album listened to on these dates: the earliest is the entry's first
   * listen, the others relistens. A date already recorded is skipped, so a
   * re-run of the same import adds nothing. An entry the user already has
   * keeps its status unless it had no listen yet. Returns how many listens
   * were written.
   */
  async addListens(
    userId: string,
    musicItemId: string,
    dates: Date[],
  ): Promise<number> {
    const entry = await this.prisma.musicEntry.findUnique({
      where: { userId_musicItemId: { userId, musicItemId } },
      select: {
        id: true,
        finishedAt: true,
        relistens: { select: { finishedAt: true } },
      },
    });
    const known = new Set(
      [entry?.finishedAt, ...(entry?.relistens ?? []).map((r) => r.finishedAt)]
        .filter((date): date is Date => date instanceof Date)
        .map((date) => date.getTime()),
    );
    const fresh = [...new Set(dates.map((date) => date.getTime()))]
      .filter((time) => !known.has(time))
      .sort((a, b) => a - b)
      .map((time) => new Date(time));
    if (fresh.length === 0) return 0;

    if (!entry) {
      const [first, ...rest] = fresh;
      await this.prisma.musicEntry.create({
        data: {
          userId,
          musicItemId,
          status: "LISTENED",
          finishedAt: first,
          relistens: { create: rest.map((finishedAt) => ({ finishedAt })) },
        },
      });
      return fresh.length;
    }

    // The first listen is the earliest of all: one the import finds before
    // it moves the entry's own date to the relistens.
    const earliest = fresh[0];
    const takesFirst = entry.finishedAt === null || earliest < entry.finishedAt;
    const relistens = takesFirst ? fresh.slice(1) : fresh;
    if (takesFirst && entry.finishedAt) relistens.push(entry.finishedAt);

    await this.prisma.$transaction([
      ...(takesFirst
        ? [
            this.prisma.musicEntry.update({
              where: { id: entry.id },
              data: {
                finishedAt: earliest,
                ...(entry.finishedAt === null && {
                  status: "LISTENED" as const,
                }),
              },
            }),
          ]
        : []),
      this.prisma.musicRelisten.createMany({
        data: relistens.map((finishedAt) => ({
          musicEntryId: entry.id,
          finishedAt,
        })),
      }),
    ]);
    return fresh.length;
  }

  async removeTitle(userId: string, musicItemId: string): Promise<void> {
    await this.prisma.musicEntry.deleteMany({ where: { userId, musicItemId } });
  }
}
