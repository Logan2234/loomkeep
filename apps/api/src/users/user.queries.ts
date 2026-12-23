import type { Prisma } from "@prisma/client";

// Query shapes on the users module's tables that other modules reuse. They
// live here, beside the table's owner, rather than as one copy per caller
// (docs/adr/0004-api-structure.md): a column change is then made once.

/**
 * What `toUserSummaryDto()` (avatar.util.ts) needs: the author, member or
 * follower card shown next to a comment, a review, a list, a message.
 * Extend it with a spread when a caller needs a little more.
 */
export const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  displayName: true,
  profileAccess: true,
  avatarUpdatedAt: true,
} satisfies Prisma.UserSelect;

/** Free text searched anywhere in a column, whatever its case. */
export function textMatch(text: string) {
  return { contains: text, mode: "insensitive" } satisfies Prisma.StringFilter;
}

/** Whoever goes by `text`: to put in an `OR`. */
export function userNameMatches(text: string): Prisma.UserWhereInput[] {
  return [{ username: textMatch(text) }, { displayName: textMatch(text) }];
}
