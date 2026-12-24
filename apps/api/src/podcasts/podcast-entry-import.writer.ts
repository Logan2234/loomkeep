import { PodcastStatus } from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * The write an import makes to PodcastEntry, kept here beside the module that
 * owns the table. No side effect runs: an import earns its XP once, at the
 * end (ImportJobService).
 */
export class PodcastEntryImportWriter {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A subscription from the file; an entry the user already has is left as it
   * is. A show listened to starts now: nothing from before counts as late.
   */
  async addShow(
    userId: string,
    podcastItemId: string,
    status: PodcastStatus,
  ): Promise<void> {
    await this.prisma.podcastEntry.upsert({
      where: { userId_podcastItemId: { userId, podcastItemId } },
      update: {},
      create: {
        userId,
        podcastItemId,
        status,
        startedAt: status === PodcastStatus.LISTENING ? new Date() : null,
      },
    });
  }
}
