import type { Prisma } from "@prisma/client";
import { USER_SUMMARY_SELECT } from "../users/user.queries";

export const AUTHOR_SELECT = {
  ...USER_SUMMARY_SELECT,
  // Only ever used locally to build the withXp gating map below — never
  // forwarded to toUserSummaryDto/the client (that would leak the setting
  // itself, not just its effect).
  preferences: { select: { hideProgression: true } },
} satisfies Prisma.UserSelect;

const MENTION_SELECT = {
  userId: true,
  start: true,
  user: { select: { id: true, username: true } },
} satisfies Prisma.CommentMentionSelect;

export const COMMENT_INCLUDE = {
  author: { select: AUTHOR_SELECT },
  mentions: { select: MENTION_SELECT },
} satisfies Prisma.CommentInclude;

export type CommentRow = Prisma.CommentGetPayload<{
  include: typeof COMMENT_INCLUDE;
}>;

/** How much of a comment a notification or an admin list quotes. */
export const COMMENT_EXCERPT_LENGTH = 120;
