// What a reading or play session tells the modules that react to it:
// gamification (the day's session XP) and social (the progress post), as the
// entry events do (docs/adr/0004-api-structure.md).
import type { Domain, WorkTargetType } from "@loomkeep/shared/enums";

/** A session row, as its feed post links it. */
export interface SessionRef {
  model: "BookSession" | "GameSession";
  id: string;
}

/** A session was logged by hand (an import publishes nothing). */
export class SessionLoggedEvent {
  static readonly NAME = "session.logged";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly session: SessionRef,
    readonly work: { type: WorkTargetType; id: string },
    /** What its feed post shows: duration, pages… */
    readonly data: Record<string, unknown>,
  ) {}
}

/** A session was edited. */
export class SessionUpdatedEvent {
  static readonly NAME = "session.updated";

  constructor(
    readonly session: SessionRef,
    readonly data: Record<string, unknown>,
  ) {}
}

/** A session was deleted, on its own or with its entry. */
export class SessionRemovedEvent {
  static readonly NAME = "session.removed";

  constructor(
    readonly userId: string,
    readonly session: SessionRef,
    /** When it was logged: the day whose session XP it may have earned. */
    readonly createdAt: Date,
  ) {}
}
