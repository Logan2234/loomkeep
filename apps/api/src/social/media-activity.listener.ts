import { ActivityType, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  EpisodeLoggedEvent,
  FilmReplayLoggedEvent,
  SeasonFinishedEvent,
} from "../media/media.events";
import { ActivityService } from "./activity.service";

/** The feed posts of a series' progress and of a film seen again. */
@Injectable()
export class MediaActivityListener {
  constructor(private readonly activity: ActivityService) {}

  @OnEvent(SeasonFinishedEvent.NAME)
  async onSeasonFinished(event: SeasonFinishedEvent): Promise<void> {
    await this.activity.emit({
      userId: event.userId,
      type: ActivityType.SEASON_FINISHED,
      domain: "MEDIA",
      targetType: WorkTargetType.MEDIA,
      targetId: event.mediaItemId,
      level: "SEASON",
      data: { seasonNumber: event.seasonNumber },
      homeFeed: true,
    });
  }

  @OnEvent(EpisodeLoggedEvent.NAME)
  async onEpisodeLogged(event: EpisodeLoggedEvent): Promise<void> {
    await this.activity.emit({
      userId: event.userId,
      type: ActivityType.PROGRESS,
      domain: "MEDIA",
      targetType: WorkTargetType.MEDIA,
      targetId: event.mediaItemId,
      level: "EPISODE",
      homeFeed: true,
    });
  }

  @OnEvent(FilmReplayLoggedEvent.NAME)
  async onFilmReplayLogged(event: FilmReplayLoggedEvent): Promise<void> {
    await this.activity.emit({
      userId: event.userId,
      type: ActivityType.REWATCHED,
      domain: "MEDIA",
      targetType: WorkTargetType.MEDIA,
      targetId: event.mediaItemId,
      homeFeed: true,
    });
  }
}
