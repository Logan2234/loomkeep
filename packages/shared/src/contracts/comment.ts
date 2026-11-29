import type { Emote } from "../enums";

/** Reaction counts on a comment, one entry per emote actually used. */
export interface CommentReactionSummaryDto {
  emote: Emote;
  count: number;
}

/** Max length of a comment's text (frontend + backend DTO). */
export const COMMENT_TEXT_MAX_LENGTH = 500;

/** How many reactions on one comment trigger the aggregated notification. */
export const COMMENT_REACTION_NOTIFY_THRESHOLD = 10;
