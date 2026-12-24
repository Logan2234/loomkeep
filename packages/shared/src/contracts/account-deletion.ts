/** Rows hard-deleted (cascade) when the account is removed. */
export type AccountDeletionDeletedCategory =
  | "LIBRARY"
  | "EPISODE_WATCHES"
  | "MOVIE_REWATCHES"
  | "GAMES"
  | "GAME_PLAYTHROUGHS"
  | "GAME_SESSIONS"
  | "BOOKS"
  | "BOOK_READINGS"
  | "BOOK_SESSIONS"
  | "READING_GOALS"
  | "SESSION_TIMER"
  | "MUSIC"
  | "MUSIC_RELISTENS"
  | "PODCASTS"
  | "PODCAST_LISTENS"
  | "LISTS"
  | "LIST_MEMBERSHIPS"
  | "LIST_MUTES"
  | "FOLLOWS"
  | "BLOCKS"
  | "REACTIONS"
  | "NOTIFICATIONS"
  | "ACTIVITY"
  | "PROGRESSION"
  | "SAVED_VIEWS"
  | "VISIBILITY_SETTINGS"
  | "DEVICES"
  | "API_KEYS"
  | "PASSKEYS"
  | "TWO_FACTOR"
  | "PUSH_SUBSCRIPTIONS"
  | "PENDING_REQUESTS"
  | "PREMIUM"
  | "REVIEW_REVISIONS";

/** Rows detached from the account (SetNull) but kept — content survives, identity doesn't. */
export type AccountDeletionAnonymizedCategory =
  "REVIEWS" | "COMMENTS" | "LIST_ITEMS_ADDED" | "REPORTS" | "IMPORTS";

/** Records the instance keeps past the account, for legal or moderation reasons. */
export type AccountDeletionKeptCategory =
  "SECURITY_EVENTS" | "MODERATION_DECISIONS" | "REMOVED_CONTENT_COPIES";

/** Days between asking for the deletion and the account actually going. */
export const ACCOUNT_DELETION_GRACE_DAYS = 14;
