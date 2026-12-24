// What a domain's library tells the modules that react to it: gamification
// (XP, achievements) and social (the activity feed). A domain publishes these
// with EventEmitter2.emitAsync() instead of calling them, so the rules (which
// XP a completed album earns) live with the module that applies them
// (docs/adr/0004-api-structure.md). emitAsync awaits every listener: they run
// before the request answers, and their error reaches the caller.
//
// The four domains share these events. Media adds its own for episodes,
// seasons and film replays (media/media.events.ts), books its reading goal
// (books/book.events.ts), and sessions theirs (work/session.events.ts).
import type { Domain } from "@loomkeep/shared/enums";
import type {
  EntryActivityTarget,
  EntryStatusChange,
} from "./entry-lifecycle.util";

/** A work entered the user's library: a true first insert, never an update. */
export class EntryAddedEvent {
  static readonly NAME = "entry.added";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly entryId: string,
    /** It is the user's first entry in this domain. */
    readonly firstInDomain: boolean,
  ) {}
}

/**
 * An entry was written, its status or favourite possibly changed. Published
 * on every write; the listener decides whether the change is worth a post.
 */
export class EntryStatusChangedEvent {
  static readonly NAME = "entry.status-changed";

  constructor(
    readonly target: EntryActivityTarget,
    readonly change: EntryStatusChange,
  ) {}
}

/** An entry reached its domain's finished status (an album listened to), or left it. */
export class EntryCompletionChangedEvent {
  static readonly NAME = "entry.completion-changed";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly entryId: string,
    readonly completed: boolean,
  ) {}
}

/** An entry was deleted, with the rows that went with it. */
export class EntryRemovedEvent {
  static readonly NAME = "entry.removed";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly entryId: string,
    /**
     * Every row the removal took, by Prisma model: the entry itself
     * (`MusicEntry`), its cycles, the user's review of the work (`Review`).
     */
    readonly removed: { model: string; ids: string[] }[],
  ) {}
}

/**
 * A cycle (a reading, a playthrough) reached its domain's finished status, or
 * left it: a reading marked read, then back to reading.
 */
export class CycleCompletionChangedEvent {
  static readonly NAME = "entry.cycle-completion-changed";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly cycle: { id: string; number: number },
    readonly completed: boolean,
    /**
     * The work's catalogued length in its domain's unit (a book's pages),
     * null when the catalogue doesn't know it.
     */
    readonly workLength: number | null,
  ) {}
}

/**
 * Finishing a work completed its saga (a book series, a game or film
 * franchise): every released work finished, nothing announced. Published on
 * each finish that leaves the saga complete; gamification pays it once.
 */
export class SagaCompletedEvent {
  static readonly NAME = "entry.saga-completed";

  constructor(
    readonly userId: string,
    readonly domain: Domain,
    readonly saga: { key: string; title: string },
    /** How many works the saga holds. */
    readonly works: number,
  ) {}
}
