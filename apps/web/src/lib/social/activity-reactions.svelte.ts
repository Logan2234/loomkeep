import type {
  ActivityEventDto,
  ActivityReactionsDto,
} from "#lib/api/generated/contracts.js";
import type { Emote } from "@loomkeep/shared/enums";

/** The emotes an activity takes, in the picker's order: no thumbs-down. */
export type ActivityEmote = Exclude<Emote, "DISLIKE">;

export const ACTIVITY_EMOTES: ActivityEmote[] = [
  "LIKE",
  "LOVE",
  "LAUGH",
  "WOW",
  "SAD",
];

type Counts = ActivityReactionsDto["counts"];

/** The counts once the viewer's reaction moves from `from` to `to`. */
export function recount(
  counts: Counts,
  from: Emote | null,
  to: Emote | null,
): Counts {
  const by = new Map(counts.map((c) => [c.emote, c.count]));
  if (from) by.set(from, (by.get(from) ?? 0) - 1);
  if (to) by.set(to, (by.get(to) ?? 0) + 1);

  return ACTIVITY_EMOTES.flatMap((emote) => {
    const count = by.get(emote) ?? 0;
    return count > 0 ? [{ emote, count }] : [];
  });
}

/**
 * One activity's reactions as the viewer sees them: the server's, or the
 * viewer's own change until the feed comes back with it.
 */
export class ActivityReactionState {
  wheelOpen = $state(false);
  reactorsOpen = $state(false);
  /** Bumped by each double tap that leaves a heart, to replay its burst. */
  hearts = $state(0);

  #event: () => ActivityEventDto;
  #send: (eventId: string, emote: ActivityEmote | null) => void;
  // Raw: `base` is compared by identity with the feed's own object.
  #local = $state.raw<{
    base: ActivityReactionsDto;
    next: ActivityReactionsDto;
  }>();

  constructor(
    event: () => ActivityEventDto,
    send: (eventId: string, emote: ActivityEmote | null) => void,
  ) {
    this.#event = event;
    this.#send = send;
  }

  get current(): ActivityReactionsDto {
    const base = this.#event().reactions;
    return this.#local?.base === base ? this.#local.next : base;
  }

  /** Picking the emote already chosen takes it back. */
  toggle(emote: Emote): void {
    const now = this.current;
    if (!now.canReact || emote === "DISLIKE") return;
    const next = now.mine === emote ? null : emote;

    this.#local = {
      base: this.#event().reactions,
      next: { ...now, mine: next, counts: recount(now.counts, now.mine, next) },
    };
    this.#send(now.eventId, next);
  }

  heart(): void {
    this.toggle("LOVE");
    if (this.current.mine === "LOVE") this.hearts += 1;
  }

  /** The server refused: back to what it last said. */
  reset(): void {
    this.#local = undefined;
  }
}
