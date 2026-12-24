import { EventEmitter2 } from "@nestjs/event-emitter";
import { ReadingGoalReachedEvent } from "../books/book.events";
import type { AchievementService } from "../gamification/achievements/achievement.service";
import { EntryXpListener } from "../gamification/entry-xp.listener";
import { MediaXpListener } from "../gamification/media-xp.listener";
import { MilestoneXpListener } from "../gamification/milestone-xp.listener";
import { SessionXpListener } from "../gamification/session-xp.listener";
import type { SessionXpService } from "../gamification/session-xp.service";
import type { XpService } from "../gamification/xp.service";
import {
  EpisodeLoggedEvent,
  EpisodesWatchedEvent,
  EpisodeWatchesRemovedEvent,
  FilmReplayLoggedEvent,
  FilmReplayRemovedEvent,
  SeasonCompletionSyncedEvent,
  SeasonFinishedEvent,
  SeriesCompletionSyncedEvent,
} from "../media/media.events";
import type { ActivityService } from "../social/activity.service";
import { EntryActivityListener } from "../social/entry-activity.listener";
import { MediaActivityListener } from "../social/media-activity.listener";
import { SessionActivityListener } from "../social/session-activity.listener";
import {
  CycleCompletionChangedEvent,
  EntryAddedEvent,
  EntryCompletionChangedEvent,
  EntryRemovedEvent,
  EntryStatusChangedEvent,
  SagaCompletedEvent,
} from "../work/entry.events";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
  SessionUpdatedEvent,
} from "../work/session.events";
import { stubAchievements, stubSessionXp, stubXp } from "./stubs";

/**
 * An event bus wired to the real entry, media, milestone and session listeners
 * over the test's XP, achievement, session XP and activity doubles, as Nest
 * wires them at runtime: a domain that publishes these events is tested on
 * the XP and posts they end in.
 */
export function entryEventBus(
  deps: {
    xp?: XpService;
    activity?: ActivityService;
    achievements?: AchievementService;
    sessionXp?: SessionXpService;
  } = {},
): EventEmitter2 {
  const bus = new EventEmitter2();
  const xpService = deps.xp ?? stubXp();
  const achievements = deps.achievements ?? stubAchievements();
  const xp = new EntryXpListener(xpService, achievements);
  const media = new MediaXpListener(xpService, achievements);
  const activityService =
    deps.activity ??
    ({
      emit: () => Promise.resolve(),
      updateLinked: () => Promise.resolve(),
      deleteLinked: () => Promise.resolve(),
    } as unknown as ActivityService);
  const activity = new EntryActivityListener(activityService);
  const milestones = new MilestoneXpListener(xpService, achievements);
  const sessionXp = new SessionXpListener(deps.sessionXp ?? stubSessionXp());
  const sessionActivity = new SessionActivityListener(activityService);
  const mediaActivity = new MediaActivityListener(activityService);

  // emitAsync awaits what a listener returns, as Nest's @OnEvent does; the
  // emitter's own type only declares void-returning listeners.
  const on = <E>(name: string, handle: (event: E) => Promise<void>) =>
    bus.on(name, handle as (event: E) => void);

  on(EntryAddedEvent.NAME, (e: EntryAddedEvent) => xp.onEntryAdded(e));
  on(EntryCompletionChangedEvent.NAME, (e: EntryCompletionChangedEvent) =>
    xp.onEntryCompletionChanged(e),
  );
  on(CycleCompletionChangedEvent.NAME, (e: CycleCompletionChangedEvent) =>
    xp.onCycleCompletionChanged(e),
  );
  on(EntryRemovedEvent.NAME, (e: EntryRemovedEvent) => xp.onEntryRemoved(e));
  on(EntryStatusChangedEvent.NAME, (e: EntryStatusChangedEvent) =>
    activity.onEntryStatusChanged(e),
  );
  on(EpisodesWatchedEvent.NAME, (e: EpisodesWatchedEvent) =>
    media.onEpisodesWatched(e),
  );
  on(EpisodeWatchesRemovedEvent.NAME, (e: EpisodeWatchesRemovedEvent) =>
    media.onEpisodeWatchesRemoved(e),
  );
  on(SeasonCompletionSyncedEvent.NAME, (e: SeasonCompletionSyncedEvent) =>
    media.onSeasonCompletionSynced(e),
  );
  on(SeriesCompletionSyncedEvent.NAME, (e: SeriesCompletionSyncedEvent) =>
    media.onSeriesCompletionSynced(e),
  );
  on(FilmReplayLoggedEvent.NAME, async (e: FilmReplayLoggedEvent) => {
    await media.onFilmReplayLogged(e);
    await mediaActivity.onFilmReplayLogged(e);
  });
  on(SeasonFinishedEvent.NAME, (e: SeasonFinishedEvent) =>
    mediaActivity.onSeasonFinished(e),
  );
  on(EpisodeLoggedEvent.NAME, (e: EpisodeLoggedEvent) =>
    mediaActivity.onEpisodeLogged(e),
  );
  on(FilmReplayRemovedEvent.NAME, (e: FilmReplayRemovedEvent) =>
    media.onFilmReplayRemoved(e),
  );
  on(SagaCompletedEvent.NAME, (e: SagaCompletedEvent) =>
    milestones.onSagaCompleted(e),
  );
  on(ReadingGoalReachedEvent.NAME, (e: ReadingGoalReachedEvent) =>
    milestones.onReadingGoalReached(e),
  );
  on(SessionLoggedEvent.NAME, async (e: SessionLoggedEvent) => {
    await sessionActivity.onSessionLogged(e);
    await sessionXp.onSessionLogged(e);
  });
  on(SessionUpdatedEvent.NAME, (e: SessionUpdatedEvent) =>
    sessionActivity.onSessionUpdated(e),
  );
  on(SessionRemovedEvent.NAME, async (e: SessionRemovedEvent) => {
    await sessionActivity.onSessionRemoved(e);
    await sessionXp.onSessionRemoved(e);
  });
  return bus;
}
