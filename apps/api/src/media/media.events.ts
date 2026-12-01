// What the media library tells gamification and social about episodes,
// seasons and film replays, beyond the entry events every domain shares
// (work/entry.events.ts). Published with EventEmitter2.emitAsync(), awaited:
// the XP rules (what a season or a series pays) live in gamification's
// MediaXpListener, the feed posts in social's MediaActivityListener
// (docs/adr/0004-api-structure.md).

/** New episode watches were logged, one or many at once. */
export class EpisodesWatchedEvent {
  static readonly NAME = "media.episodes-watched";

  constructor(
    readonly userId: string,
    readonly watchIds: string[],
  ) {}
}

/** Episode watches were removed (unwatched, undone, the entry deleted). */
export class EpisodeWatchesRemovedEvent {
  static readonly NAME = "media.episode-watches-removed";

  constructor(
    readonly userId: string,
    readonly watchIds: string[],
  ) {}
}

/**
 * A season's completion after a change to its watches: published for every
 * season a change touched, so it may repeat a state already known.
 */
export class SeasonCompletionSyncedEvent {
  static readonly NAME = "media.season-completion-synced";

  constructor(
    readonly userId: string,
    readonly seasonId: string,
    readonly complete: boolean,
    /** The season's episodes, which a completed season is paid by. */
    readonly episodes: number,
  ) {}
}

/**
 * A series' completion after a change to its watches, for every series a
 * change touched: like seasons, it may repeat a state already known.
 */
export class SeriesCompletionSyncedEvent {
  static readonly NAME = "media.series-completion-synced";

  constructor(
    readonly userId: string,
    readonly entryId: string,
    readonly complete: boolean,
    /** The series' regular seasons, which a completed series is paid by. */
    readonly seasons: number,
  ) {}
}

/** A film was logged as seen again. */
export class FilmReplayLoggedEvent {
  static readonly NAME = "media.film-replay-logged";

  constructor(
    readonly userId: string,
    readonly replayId: string,
    readonly mediaItemId: string,
  ) {}
}

/** A logged rewatch of a film was deleted. */
export class FilmReplayRemovedEvent {
  static readonly NAME = "media.film-replay-removed";

  constructor(
    readonly userId: string,
    readonly replayId: string,
  ) {}
}

/**
 * A season became fully watched: it wasn't before the change that completed
 * it, so a season already complete never publishes this again.
 */
export class SeasonFinishedEvent {
  static readonly NAME = "media.season-finished";

  constructor(
    readonly userId: string,
    readonly mediaItemId: string,
    readonly seasonNumber: number,
  ) {}
}

/**
 * One episode was marked watched on its own, not with its season or up to
 * it, and not by a retried request.
 */
export class EpisodeLoggedEvent {
  static readonly NAME = "media.episode-logged";

  constructor(
    readonly userId: string,
    readonly mediaItemId: string,
  ) {}
}
