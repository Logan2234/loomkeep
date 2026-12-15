/** A listen of an album beyond its first one was logged. */
export class AlbumRelistenLoggedEvent {
  static readonly NAME = "music.album-relisten-logged";

  constructor(
    readonly userId: string,
    readonly relistenId: string,
  ) {}
}

/** A logged relisten of an album was deleted. */
export class AlbumRelistenRemovedEvent {
  static readonly NAME = "music.album-relisten-removed";

  constructor(
    readonly userId: string,
    readonly relistenId: string,
  ) {}
}
