import type { Emote } from "@loomkeep/shared/enums";

/** How many members reacted to an activity with one emote. */
export class ActivityReactionCountResponseDto {
  emote!: Emote;
  count!: number;
}

/** The reactions on an activity, as one viewer sees them. */
export class ActivityReactionsResponseDto {
  /**
   * The event reactions are written to. An aggregated run (a binge) keeps
   * them on its oldest event, which differs from the item's `id`.
   */
  eventId!: string;

  /** One entry per emote used, in the picker's order. */
  counts!: ActivityReactionCountResponseDto[];

  /** The viewer's own reaction, if any. */
  mine!: Emote | null;

  /** False on the viewer's own activity: they see reactions, never add one. */
  canReact!: boolean;

  /** The actor is a friend the viewer may write to privately. */
  canReply!: boolean;
}
