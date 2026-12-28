export const INVITATION_LABEL_MAX_LENGTH = 60;

export type AdminUserSecondFactor = "TOTP" | "EMAIL" | "WEBAUTHN";

/** The admin users table's sortable columns. */
export const ADMIN_USER_SORTS = ["created", "active", "library", "xp"] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

/**
 * Derived, never stored: `revoked` wins over everything, then `used` (every
 * place taken), then `expired`; a multi-use link that still has room is
 * `pending` even after its first redemption.
 */
export const ADMIN_INVITATION_STATUSES = [
  "pending",
  "used",
  "expired",
  "revoked",
] as const;
export type AdminInvitationStatus = (typeof ADMIN_INVITATION_STATUSES)[number];

/** Validity choices offered when minting an invitation, in days. */
export const INVITATION_VALIDITY_DAYS = [1, 7, 30] as const;

/** Upper bound on the places of one multi-use ("family") link. */
export const INVITATION_MAX_USES = 20;

/** Extra server-side filter for the admin users list, on top of free-text search. */
export const ADMIN_USER_FILTERS = [
  "all",
  "admin",
  "unverified",
  "never",
  "premium",
  "deletion",
  "suspended",
  "onboarding",
  "inactive",
] as const;

export type AdminUserFilter = (typeof ADMIN_USER_FILTERS)[number];

/** The library tiles of the admin account drawer, one per counter of the stats. */
export const ADMIN_USER_LIBRARY_KINDS = [
  "movies",
  "series",
  "anime",
  "games",
  "books",
  "music",
  "podcasts",
] as const;

export type AdminUserLibraryKind = (typeof ADMIN_USER_LIBRARY_KINDS)[number];
