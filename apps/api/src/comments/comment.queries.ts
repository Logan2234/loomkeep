import type { Prisma } from "@prisma/client";
import { AUTHOR_SELECT } from "../users/user.queries";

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
