import { Domain, XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { finishedSerialEntry } from "../podcasts/podcast-listens.queries";
import {
  EpisodeListensRemovedEvent,
  EpisodesListenedEvent,
} from "../podcasts/podcast.events";
import { PrismaService } from "../prisma/prisma.service";
import { EntryCompletionChangedEvent } from "../work/entry.events";
import { AchievementService } from "./achievements/achievement.service";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "./achievements/triggers";
import { XpService } from "./xp.service";

/** The XP rules of a podcast's episodes, and of a serial one heard to its end. */
@Injectable()
export class PodcastXpListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
  ) {}

  /**
   * Only a dated first listen pays; every listen counts for the achievements,
   * a past marked at once included.
   */
  @OnEvent(EpisodesListenedEvent.NAME)
  async onEpisodesListened(event: EpisodesListenedEvent): Promise<void> {
    await this.xp.awardMany(
      event.userId,
      XpReason.PODCAST_EPISODE_LISTENED,
      event.firstListenIds,
    );
    await this.payFinishedSerial(event.userId, event.podcastItemId);
    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.PODCAST_EPISODE_LISTENED],
    );
  }

  @OnEvent(EpisodeListensRemovedEvent.NAME)
  async onEpisodeListensRemoved(
    event: EpisodeListensRemovedEvent,
  ): Promise<void> {
    const { userId, podcastItemId } = event;
    await this.xp.revokeBySource(userId, "PodcastListen", event.listenIds);

    if (await finishedSerialEntry(this.prisma, userId, podcastItemId)) return;
    const entry = await this.prisma.podcastEntry.findUnique({
      where: { userId_podcastItemId: { userId, podcastItemId } },
      select: { id: true },
    });
    if (entry) await this.xp.revokeBySource(userId, "PodcastEntry", [entry.id]);
  }

  /** Marked as listened to, or no longer so. */
  @OnEvent(EntryCompletionChangedEvent.NAME)
  async onEntryCompletionChanged(
    event: EntryCompletionChangedEvent,
  ): Promise<void> {
    if (event.domain !== Domain.PODCASTS) return;
    const { userId, entryId } = event;

    if (!event.completed) {
      await this.xp.revokeBySource(userId, "PodcastEntry", [entryId]);
      return;
    }

    const { podcastItemId } = await this.prisma.podcastEntry.findUniqueOrThrow({
      where: { id: entryId },
      select: { podcastItemId: true },
    });
    await this.payFinishedSerial(userId, podcastItemId);
    await this.achievements.evaluate(
      userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.PODCAST_COMPLETED],
    );
  }

  private async payFinishedSerial(
    userId: string,
    podcastItemId: string,
  ): Promise<void> {
    const entry = await finishedSerialEntry(this.prisma, userId, podcastItemId);
    if (entry)
      await this.xp.award(userId, XpReason.PODCAST_COMPLETED, entry.id);
  }
}
