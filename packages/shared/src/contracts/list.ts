import type { WorkTargetType } from "../enums";

export const LIST_LIMITS = {
  title: 100,
  description: 500,
  itemNote: 280,
  /** Items in one list: the list screen loads them all at once. */
  items: 2000,
} as const;

/** Work-level target types a list item may reference — no SEASON/EPISODE. */
export const LIST_ITEM_TARGET_TYPES = [
  "MEDIA",
  "GAME",
  "BOOK",
  "MUSIC",
  "PODCAST",
] as const satisfies WorkTargetType[];
export type ListItemTargetType = (typeof LIST_ITEM_TARGET_TYPES)[number];

/**
 * The current user's relationship to a list: full control (OWNER), granted
 * edit access via ListMember (EDITOR), or read-only (VIEWER).
 * MODERATOR: an admin on a list with a pending report against it — can edit
 * it like its owner (visibility included) before recording the decision.
 */
export type ListViewerRole = "OWNER" | "EDITOR" | "MODERATOR" | "VIEWER";

/** Which of the user's own lists already contain a target, keyed by list id (value = item id). */
export type ListMembershipDto = Record<string, string>;
