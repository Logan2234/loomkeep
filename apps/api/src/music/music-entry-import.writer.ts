import type { MusicStatus } from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * The writes a CSV import or the starter deck makes to MusicEntry, kept here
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

  async removeTitle(userId: string, musicItemId: string): Promise<void> {
    await this.prisma.musicEntry.deleteMany({ where: { userId, musicItemId } });
  }
}
