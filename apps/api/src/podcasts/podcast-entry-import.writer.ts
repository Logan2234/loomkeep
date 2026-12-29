import { PodcastStatus } from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * The writes an import or the starter deck makes to PodcastEntry, kept here
 * beside the module that owns the table. No side effect runs: an import earns
 * its XP once, at the end (ImportJobService), a starter answer none.
 */
export class PodcastEntryImportWriter {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A show from the file or the deck; an entry the user already has is left as it
   * is. A show listened to starts now: nothing from before counts as late.
   */
  async addShow(
    userId: string,
    podcastItemId: string,
    status: PodcastStatus,
    favorite = false,
  ): Promise<void> {
    await this.prisma.podcastEntry.upsert({
      where: { userId_podcastItemId: { userId, podcastItemId } },
      update: {},
      create: {
        userId,
        podcastItemId,
        status,
        favorite,
        startedAt: status === PodcastStatus.LISTENING ? new Date() : null,
      },
    });
  }

  async removeTitle(userId: string, podcastItemId: string): Promise<void> {
    await this.prisma.podcastEntry.deleteMany({
      where: { userId, podcastItemId },
    });
  }
}
