// What the podcast library tells gamification about episodes, beyond the entry
// events every domain shares (work/entry.events.ts). Published with
// EventEmitter2.emitAsync(), awaited (docs/adr/0004-api-structure.md).

/** Episodes of a show were marked as listened to. */
export class EpisodesListenedEvent {
  static readonly NAME = "podcasts.episodes-listened";

  constructor(
    readonly userId: string,
    readonly podcastItemId: string,
    /**
     * Each episode's first listen, when it is dated: neither a repeat nor a
     * past marked all at once.
     */
    readonly firstListenIds: string[],
  ) {}
}

/** Listens of a show were removed: unmarked, or their marking undone. */
export class EpisodeListensRemovedEvent {
  static readonly NAME = "podcasts.episode-listens-removed";

  constructor(
    readonly userId: string,
    readonly podcastItemId: string,
    readonly listenIds: string[],
  ) {}
}
