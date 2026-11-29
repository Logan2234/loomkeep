import { EventEmitter2 } from "@nestjs/event-emitter";
import type { AchievementService } from "../gamification/achievements/achievement.service";
import { EntryXpListener } from "../gamification/entry-xp.listener";
import { MediaXpListener } from "../gamification/media-xp.listener";
import type { XpService } from "../gamification/xp.service";
import {
  EpisodesWatchedEvent,
  EpisodeWatchesRemovedEvent,
  FilmReplayLoggedEvent,
  FilmReplayRemovedEvent,
  SeasonCompletionSyncedEvent,
  SeriesCompletionSyncedEvent,
} from "../media/media.events";
import type { ActivityService } from "../social/activity.service";
import { EntryActivityListener } from "../social/entry-activity.listener";
import {
  CycleCompletionChangedEvent,
  EntryAddedEvent,
  EntryCompletedEvent,
  EntryRemovedEvent,
  EntryStatusChangedEvent,
} from "../work/entry.events";
import { stubAchievements, stubXp } from "./stubs";

/**
 * An event bus wired to the real entry and media XP listeners over the test's XP,
 * achievement and activity doubles, as Nest wires them at runtime: a domain that publishes
 * entry events is tested on the XP and posts they end in.
 */
export function entryEventBus(
  deps: {
    xp?: XpService;
    activity?: ActivityService;
    achievements?: AchievementService;
  } = {},
): EventEmitter2 {
  const bus = new EventEmitter2();
  const xpService = deps.xp ?? stubXp();
  const achievements = deps.achievements ?? stubAchievements();
  const xp = new EntryXpListener(xpService, achievements);
  const media = new MediaXpListener(xpService, achievements);
  const activity = new EntryActivityListener(
    deps.activity ??
      ({ emit: () => Promise.resolve() } as unknown as ActivityService),
  );

  // emitAsync awaits what a listener returns, as Nest's @OnEvent does; the
  // emitter's own type only declares void-returning listeners.
  const on = <E>(name: string, handle: (event: E) => Promise<void>) =>
    bus.on(name, handle as (event: E) => void);

  on(EntryAddedEvent.NAME, (e: EntryAddedEvent) => xp.onEntryAdded(e));
  on(EntryCompletedEvent.NAME, (e: EntryCompletedEvent) =>
    xp.onEntryCompleted(e),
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
  on(FilmReplayLoggedEvent.NAME, (e: FilmReplayLoggedEvent) =>
    media.onFilmReplayLogged(e),
  );
  on(FilmReplayRemovedEvent.NAME, (e: FilmReplayRemovedEvent) =>
    media.onFilmReplayRemoved(e),
  );
  return bus;
}
