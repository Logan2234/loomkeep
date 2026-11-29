import { XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  EpisodesWatchedEvent,
  EpisodeWatchesRemovedEvent,
  FilmReplayLoggedEvent,
  FilmReplayRemovedEvent,
  SeasonCompletionSyncedEvent,
  SeriesCompletionSyncedEvent,
} from "../media/media.events";
import { AchievementService } from "./achievements/achievement.service";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "./achievements/triggers";
import { seasonCompletedXp, seriesCompletedXp } from "./xp-rules";
import { XpService } from "./xp.service";

/**
 * The XP rules of a series' episodes and seasons and of a film's rewatches.
 * Awards are idempotent per source, so a completion published again pays
 * nothing more.
 */
@Injectable()
export class MediaXpListener {
  constructor(
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
  ) {}

  /** EPISODE_WATCHED for each new watch, and the achievements it may unlock. */
  @OnEvent(EpisodesWatchedEvent.NAME)
  async onEpisodesWatched(event: EpisodesWatchedEvent): Promise<void> {
    if (event.watchIds.length === 0) return;

    await this.xp.awardMany(
      event.userId,
      XpReason.EPISODE_WATCHED,
      event.watchIds,
    );
    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.EPISODE_WATCHED],
    );
  }

  @OnEvent(EpisodeWatchesRemovedEvent.NAME)
  async onEpisodeWatchesRemoved(
    event: EpisodeWatchesRemovedEvent,
  ): Promise<void> {
    await this.xp.revokeBySource(event.userId, "EpisodeWatch", event.watchIds);
  }

  /** SEASON_COMPLETED by the season's episodes, taken back once it isn't. */
  @OnEvent(SeasonCompletionSyncedEvent.NAME)
  async onSeasonCompletionSynced(
    event: SeasonCompletionSyncedEvent,
  ): Promise<void> {
    if (!event.complete) {
      await this.xp.revokeBySource(event.userId, "Season", [event.seasonId]);
      return;
    }

    await this.xp.award(
      event.userId,
      XpReason.SEASON_COMPLETED,
      event.seasonId,
      seasonCompletedXp(event.episodes),
    );
  }

  /**
   * SERIES_COMPLETED by the series' seasons, and its achievements; taken back
   * once it isn't (filed under the entry, as MOVIE_WATCHED is for a film).
   */
  @OnEvent(SeriesCompletionSyncedEvent.NAME)
  async onSeriesCompletionSynced(
    event: SeriesCompletionSyncedEvent,
  ): Promise<void> {
    if (!event.complete) {
      await this.xp.revokeBySource(event.userId, "MediaEntry", [event.entryId]);
      return;
    }

    await this.xp.award(
      event.userId,
      XpReason.SERIES_COMPLETED,
      event.entryId,
      seriesCompletedXp(event.seasons),
    );
    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.SERIES_COMPLETED],
    );
  }

  @OnEvent(FilmReplayLoggedEvent.NAME)
  async onFilmReplayLogged(event: FilmReplayLoggedEvent): Promise<void> {
    await this.xp.award(event.userId, XpReason.MOVIE_REPLAYED, event.replayId);
  }

  @OnEvent(FilmReplayRemovedEvent.NAME)
  async onFilmReplayRemoved(event: FilmReplayRemovedEvent): Promise<void> {
    await this.xp.revokeBySource(event.userId, "MovieReplay", [event.replayId]);
  }
}
