import type { Emote } from "@loomkeep/shared/enums";
import type { CommentReactionSummaryResponseDto } from "./dto/comment-reaction-summary-response.dto";

export interface ReactionSummary {
  reactions: CommentReactionSummaryResponseDto[];
  myReaction: Emote | null;
}

/** The reactions on one comment or message, counted by emote, first used first. */
export function summarizeReactions(
  rows: { userId: string; emote: Emote }[],
  viewerId: string,
): ReactionSummary {
  const counts = new Map<Emote, number>();
  let myReaction: Emote | null = null;

  for (const { userId, emote } of rows) {
    counts.set(emote, (counts.get(emote) ?? 0) + 1);
    if (userId === viewerId) myReaction = emote;
  }

  return {
    reactions: [...counts].map(([emote, count]) => ({ emote, count })),
    myReaction,
  };
}
