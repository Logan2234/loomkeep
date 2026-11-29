import type { Emote } from "@loomkeep/shared/enums";

/** Reaction counts on a comment, one entry per emote actually used. */
export class CommentReactionSummaryResponseDto {
  emote!: Emote;
  count!: number;
}
