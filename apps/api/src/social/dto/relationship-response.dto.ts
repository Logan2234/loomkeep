/**
 * The viewer's relationship to a target user, from the viewer's point of view.
 * A block by the target is never surfaced here — a target who blocked the
 * viewer reads as "not found" instead.
 */
export class RelationshipResponseDto {
  isSelf!: boolean;

  /** Accepted outgoing follow (viewer → target): you follow them. */
  following!: boolean;

  /** Pending outgoing follow: you requested to follow a PRIVATE profile. */
  requested!: boolean;

  /** Accepted incoming follow (target → viewer): they follow you. */
  followsYou!: boolean;

  /** Viewer sees the target's FRIENDS-audience content. */
  isFriend!: boolean;

  /** You have blocked them. */
  blocking!: boolean;
}
