// String-literal const objects instead of TS enums: same ergonomics,
// but the values survive as plain strings across the API boundary.

/**
 * Top-level content domain a user can compose their app from. MEDIA groups
 * MOVIE/SERIES/ANIME; BOOKS, GAMES and MUSIC have their own screens (search,
 * library, stats, imports). `User.enabledDomains` records which ones the user
 * keeps visible — the nav filters on it today (see web `isDomainEnabled`);
 * search and notification filtering still follow.
 *
 * PODCASTS is in early access: shows only, no episode yet. BOARDGAMES (board
 * games — distinct from GAMES, i.e. video games) is a placeholder: no screens
 * or catalogue tables back it yet, it surfaces everywhere as "coming soon".
 * Both are off by default (never in the `enabledDomains` default), opt-in from
 * /settings.
 */
export const Domain = {
  MEDIA: "MEDIA",
  BOOKS: "BOOKS",
  GAMES: "GAMES",
  MUSIC: "MUSIC",
  PODCASTS: "PODCASTS",
  BOARDGAMES: "BOARDGAMES",
} as const;

export type Domain = (typeof Domain)[keyof typeof Domain];

/** A card of the starter deck (UX-09): the kind of work it deals. */
export const StarterCardKind = {
  MOVIE: "MOVIE",
  SERIES: "SERIES",
  ANIME: "ANIME",
  GAME: "GAME",
  BOOK: "BOOK",
  ALBUM: "ALBUM",
  PODCAST: "PODCAST",
} as const;

export type StarterCardKind =
  (typeof StarterCardKind)[keyof typeof StarterCardKind];

/**
 * Domains gated behind premium regardless of the user's own `enabledDomains`
 * toggle — see docs/adr/0001-open-core-agpl.md. Shared so the API
 * (DomainGateService, server-side enforcement) and the web (settings UI
 * lock/tooltip) agree on the same list. Music left it on coming out of early
 * access (MUS-60).
 */
export const PREMIUM_DOMAINS: readonly Domain[] = [
  Domain.PODCASTS,
  Domain.BOARDGAMES,
];

/**
 * Operational permission level, orthogonal to `UserEntitlement` (the paid-tier
 * seam, see docs/adr/0001-open-core-agpl.md). A single self-host admin today;
 * `ADMIN` is granted via the `ADMIN_EMAIL` bootstrap or the admin panel, never
 * by plan value.
 */
export const Role = {
  USER: "USER",
  ADMIN: "ADMIN",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

/**
 * Paid tier, mirrors Prisma's `Plan` enum on `UserEntitlement.plan` (see
 * docs/adr/0001-open-core-agpl.md). Set today only by an admin from the
 * user panel or directly in the database — no billing wired up yet.
 */
export const Plan = {
  FREE: "FREE",
  PREMIUM: "PREMIUM",
} as const;

export type Plan = (typeof Plan)[keyof typeof Plan];

/**
 * Where a push subscription delivers, mirrors Prisma's `PushPlatform`: a
 * browser through Web Push, or the Android app through Firebase Cloud
 * Messaging.
 */
export const PushPlatform = {
  WEB: "WEB",
  ANDROID: "ANDROID",
} as const;

export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

/**
 * How often a user wants the "new episode" digest delivered on a given
 * channel (email/push, configured independently). `DAILY` requires
 * effective premium (see `EntitlementService.isEffectivelyPremium`) — a
 * downgraded/non-premium account is served at `WEEKLY` cadence instead of
 * losing the content, never silently switched back to `DISABLED`.
 */
export const DigestCadence = {
  DISABLED: "DISABLED",
  WEEKLY: "WEEKLY",
  DAILY: "DAILY",
} as const;

export type DigestCadence = (typeof DigestCadence)[keyof typeof DigestCadence];

/**
 * In-app notification kinds. Stored as a plain string on `Notification.type`
 * (new kinds need no migration); this list is the shared vocabulary the API
 * emits and the web renders.
 */
export const NotificationType = {
  NEW_EPISODE: "NEW_EPISODE",
  NEW_MOVIE: "NEW_MOVIE",
  NEW_GAME: "NEW_GAME",
  NEW_ALBUM: "NEW_ALBUM",
  NEW_PODCAST_EPISODE: "NEW_PODCAST_EPISODE",
  /** Someone started following you (public profile). */
  FOLLOW: "FOLLOW",
  /** Someone asked to follow your private profile. */
  FOLLOW_REQUEST: "FOLLOW_REQUEST",
  FOLLOW_ACCEPTED: "FOLLOW_ACCEPTED",
  COMMENT_REPLY: "COMMENT_REPLY",
  COMMENT_MENTION: "COMMENT_MENTION",
  /** Your comment crossed the reaction notification threshold. */
  COMMENT_REACTIONS: "COMMENT_REACTIONS",
  /**
   * Members reacted to one of your activity events, grouped while unread.
   * `data.workTitle`, `data.activityType`, `data.reactors` (latest first),
   * `data.total`, `data.emotes`.
   */
  ACTIVITY_REACTION: "ACTIVITY_REACTION",
  /** Someone added you as an editor on one of their lists. */
  LIST_MEMBER_ADDED: "LIST_MEMBER_ADDED",
  /** Someone else added a work to a list you own or edit. */
  LIST_ITEM_ADDED: "LIST_ITEM_ADDED",
  /** A moderation decision (content removal) was taken against you — see ModerationDecision. */
  MODERATION_ACTION: "MODERATION_ACTION",
  /** DSA art. 16(5): a report you filed has been resolved or dismissed. */
  REPORT_RESOLVED: "REPORT_RESOLVED",
  /** The password changed while API keys are active: worth a look. `data.count`. */
  API_KEYS_REVIEW: "API_KEYS_REVIEW",
  /** A key found in public by GitHub's secret scanning was revoked. `data.name`, `data.foundAt`. */
  API_KEY_LEAKED: "API_KEY_LEAKED",
  /** A key expires within a week. `data.name`, `data.expiresAt`. */
  API_KEY_EXPIRING: "API_KEY_EXPIRING",
  /** An import finished while its owner wasn't in the app. `data.source`, `data.failed`. */
  IMPORT_FINISHED: "IMPORT_FINISHED",
  /**
   * A new work joined a saga you finished part of. `data.sagaKey`,
   * `data.sagaTitle`.
   */
  SAGA_SEQUEL_ANNOUNCED: "SAGA_SEQUEL_ANNOUNCED",
  /** Someone joined the instance through your invitation. */
  INVITATION_ACCEPTED: "INVITATION_ACCEPTED",
  /** Your review crossed the upvote notification threshold. `data.count`. */
  REVIEW_VOTES: "REVIEW_VOTES",
} as const;

export type NotificationType =
  (typeof NotificationType)[keyof typeof NotificationType];

/**
 * Activity-feed event kinds (P4). Stored as a plain string on
 * `ActivityEvent.type`. Which ones reach the home feed vs a profile timeline is
 * decided at emit time (the `homeFeed` flag), per the feed matrix.
 */
export const ActivityType = {
  ADDED: "ADDED",
  STARTED: "STARTED",
  FINISHED: "FINISHED",
  DROPPED: "DROPPED",
  REWATCHED: "REWATCHED",
  PROGRESS: "PROGRESS",
  FAVORITED: "FAVORITED",
  REVIEWED: "REVIEWED",
  LIST_CREATED: "LIST_CREATED",
  LIST_ITEM_ADDED: "LIST_ITEM_ADDED",
  /** A list's visibility moved from PRIVATE to FRIENDS/PUBLIC. */
  LIST_SHARED: "LIST_SHARED",
  /**
   * Every episode of one season now watched — distinct from the work-level
   * FINISHED, so a feed can tell "finished season 3" from "finished the
   * whole show". MEDIA only, level SEASON, `data.seasonNumber` set.
   */
  SEASON_FINISHED: "SEASON_FINISHED",
} as const;

export type ActivityType = (typeof ActivityType)[keyof typeof ActivityType];

export const SessionSource = {
  MANUAL: "MANUAL",
  TIMER: "TIMER",
  IMPORT: "IMPORT",
} as const;

export type SessionSource = (typeof SessionSource)[keyof typeof SessionSource];

export const TrackingCycleStatus = {
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  DROPPED: "DROPPED",
} as const;

export type TrackingCycleStatus =
  (typeof TrackingCycleStatus)[keyof typeof TrackingCycleStatus];

export const SessionCycleAction = {
  CONTINUE: "CONTINUE",
  RESTART: "RESTART",
  HISTORY_ONLY: "HISTORY_ONLY",
} as const;

export type SessionCycleAction =
  (typeof SessionCycleAction)[keyof typeof SessionCycleAction];

/**
 * Kind of media, all from TMDB: ANIME is a show TMDB files as a Japanese
 * animation (docs/adr/0007-anime-from-tmdb.md).
 */
export const MediaType = {
  MOVIE: "MOVIE",
  SERIES: "SERIES",
  ANIME: "ANIME",
} as const;

export type MediaType = (typeof MediaType)[keyof typeof MediaType];

/**
 * External catalogue a media or an ID comes from — media's subset of the
 * Prisma `ExternalSource`, which holds every domain's catalogues (GameSource,
 * BookSource and MusicSource are the others), each column limited to its
 * domain's by a CHECK. TMDB is canonical (we fetch from it); TVDB and IMDB
 * are secondary identifiers kept for reconciliation (e.g. TV Time import),
 * ANILIST the id an anime had before it moved to TMDB.
 */
export const MediaSource = {
  TMDB: "TMDB",
  ANILIST: "ANILIST",
  TVDB: "TVDB",
  IMDB: "IMDB",
} as const;

export type MediaSource = (typeof MediaSource)[keyof typeof MediaSource];

/** Sources the catalogue can be queried from (canonical only). */
export const CatalogSource = {
  TMDB: MediaSource.TMDB,
} as const;

export type CatalogSource = (typeof CatalogSource)[keyof typeof CatalogSource];

export const GameSource = {
  IGDB: "IGDB",
} as const;

export type GameSource = (typeof GameSource)[keyof typeof GameSource];

/**
 * Status of a game in a user's library. The first play session moves BACKLOG
 * to PLAYING, but completion and abandonment remain explicit user choices.
 * BACKLOG doubles as the wishlist ("want to play"). ONGOING is a game without
 * an end one keeps coming back to; PAUSED, one set aside to be taken up again:
 * playing it puts it back to PLAYING.
 */
export const GameStatus = {
  BACKLOG: "BACKLOG",
  PLAYING: "PLAYING",
  ONGOING: "ONGOING",
  PAUSED: "PAUSED",
  COMPLETED: "COMPLETED",
  DROPPED: "DROPPED",
} as const;

export type GameStatus = (typeof GameStatus)[keyof typeof GameStatus];

/**
 * How the user holds a work, in any domain — mirrors the Prisma enum. Each
 * domain accepts only its own subset (MediaOwnershipStatus,
 * GameOwnershipStatus, BookOwnershipStatus, MusicOwnershipStatus below),
 * which its DTOs validate against and the entry tables enforce in SQL.
 */
export const OwnershipStatus = {
  NONE: "NONE",
  PHYSICAL: "PHYSICAL",
  DIGITAL: "DIGITAL",
  STREAMING: "STREAMING",
  SUBSCRIPTION: "SUBSCRIPTION",
  AUDIO: "AUDIO",
  BORROWED: "BORROWED",
} as const;

export type OwnershipStatus =
  (typeof OwnershipStatus)[keyof typeof OwnershipStatus];

/**
 * How the user holds a game, if at all: the games subset of OwnershipStatus. NONE (default, unset) is the vast
 * majority of entries — this is opt-in. DIGITAL/SUBSCRIPTION pair with a
 * free-form `ownershipSource` (e.g. "Steam", "Xbox Game Pass").
 */
export const GameOwnershipStatus = {
  NONE: "NONE",
  PHYSICAL: "PHYSICAL",
  DIGITAL: "DIGITAL",
  SUBSCRIPTION: "SUBSCRIPTION",
  BORROWED: "BORROWED",
} as const;

export type GameOwnershipStatus =
  (typeof GameOwnershipStatus)[keyof typeof GameOwnershipStatus];

/**
 * How precisely a game's release date is known, after IGDB's `date_format`.
 * Anything but DAY dates the release to its period's first day.
 */
export const ReleaseDatePrecision = {
  DAY: "DAY",
  MONTH: "MONTH",
  QUARTER: "QUARTER",
  YEAR: "YEAR",
  /** Announced, not dated. */
  TBD: "TBD",
} as const;

export type ReleaseDatePrecision =
  (typeof ReleaseDatePrecision)[keyof typeof ReleaseDatePrecision];

export const BookSource = {
  OPEN_LIBRARY: "OPEN_LIBRARY",
} as const;

export type BookSource = (typeof BookSource)[keyof typeof BookSource];

/**
 * Status of a book in a user's library. Reading sessions move TO_READ to
 * READING and then READ once page progress reaches the selected edition's
 * reference page count. PAUSED (set aside, until the next session) and
 * DROPPED remain explicit user choices. TO_READ
 * doubles as the wishlist ("want to read").
 */
export const BookStatus = {
  TO_READ: "TO_READ",
  READING: "READING",
  PAUSED: "PAUSED",
  READ: "READ",
  DROPPED: "DROPPED",
} as const;

export type BookStatus = (typeof BookStatus)[keyof typeof BookStatus];

/**
 * How the user holds a book, if at all. NONE (default, unset) is the vast
 * majority of entries — this is opt-in. DIGITAL/AUDIO pair with a free-form
 * `ownershipSource` (e.g. "Kindle", "Audible").
 * The subset of OwnershipStatus this domain accepts.
 */
export const BookOwnershipStatus = {
  NONE: "NONE",
  PHYSICAL: "PHYSICAL",
  DIGITAL: "DIGITAL",
  AUDIO: "AUDIO",
  BORROWED: "BORROWED",
} as const;

export type BookOwnershipStatus =
  (typeof BookOwnershipStatus)[keyof typeof BookOwnershipStatus];

/**
 * Status of a media in a user's library. PLANNED doubles as the watchlist.
 *
 * DROPPED is the only user-set status (a manual "I quit, won't return"
 * override); the others are derived at read time from watch progress + airing
 * status (see `deriveStatus`). UP_TO_DATE ("caught up") applies to series/anime
 * whose every episode out is seen, more being expected; REWATCHING to those
 * seen again from the start. Neither is ever persisted. A WATCHING entry left untouched for a while reads as "dormant"
 * (see `isDormant`), a derived signal — not a status.
 */
export const EntryStatus = {
  WATCHING: "WATCHING",
  COMPLETED: "COMPLETED",
  PLANNED: "PLANNED",
  DROPPED: "DROPPED",
  UP_TO_DATE: "UP_TO_DATE",
  REWATCHING: "REWATCHING",
} as const;

export type EntryStatus = (typeof EntryStatus)[keyof typeof EntryStatus];

/**
 * How the user holds a movie/series/anime, if at all. NONE (default, unset)
 * is the vast majority of entries — this is opt-in. DIGITAL/STREAMING pair
 * with a free-form `ownershipSource` (e.g. "Apple TV", "Netflix").
 * The subset of OwnershipStatus this domain accepts.
 */
export const MediaOwnershipStatus = {
  NONE: "NONE",
  PHYSICAL: "PHYSICAL",
  DIGITAL: "DIGITAL",
  STREAMING: "STREAMING",
  BORROWED: "BORROWED",
} as const;

export type MediaOwnershipStatus =
  (typeof MediaOwnershipStatus)[keyof typeof MediaOwnershipStatus];

export const MusicSource = {
  MUSICBRAINZ: "MUSICBRAINZ",
} as const;

export type MusicSource = (typeof MusicSource)[keyof typeof MusicSource];

/**
 * Status of an album in a user's library, the same four steps as
 * GameStatus/BookStatus: LISTENING is an album being discovered over several
 * plays, DROPPED one that didn't take. TO_LISTEN doubles as the wishlist.
 */
export const MusicStatus = {
  TO_LISTEN: "TO_LISTEN",
  LISTENING: "LISTENING",
  LISTENED: "LISTENED",
  DROPPED: "DROPPED",
} as const;

export type MusicStatus = (typeof MusicStatus)[keyof typeof MusicStatus];

/**
 * How the user holds an album, if at all. NONE (default, unset) is the vast
 * majority of entries — this is opt-in. DIGITAL/STREAMING pair with a
 * free-form `ownershipSource` (e.g. "Bandcamp", "Spotify").
 * The subset of OwnershipStatus this domain accepts.
 */
export const MusicOwnershipStatus = {
  NONE: "NONE",
  PHYSICAL: "PHYSICAL",
  DIGITAL: "DIGITAL",
  STREAMING: "STREAMING",
  BORROWED: "BORROWED",
} as const;

export type MusicOwnershipStatus =
  (typeof MusicOwnershipStatus)[keyof typeof MusicOwnershipStatus];

export const PodcastSource = {
  PODCAST_INDEX: "PODCAST_INDEX",
} as const;

export type PodcastSource = (typeof PodcastSource)[keyof typeof PodcastSource];

/**
 * Status of a podcast in a user's library, the same four steps as
 * MusicStatus: LISTENING is a show being followed, LISTENED one that is over
 * and heard. TO_LISTEN is the wishlist: none of its episodes counts as late.
 */
export const PodcastStatus = {
  TO_LISTEN: "TO_LISTEN",
  LISTENING: "LISTENING",
  LISTENED: "LISTENED",
  DROPPED: "DROPPED",
} as const;

export type PodcastStatus = (typeof PodcastStatus)[keyof typeof PodcastStatus];

/** What the feed says an episode is. A trailer never counts as late. */
export const PodcastEpisodeType = {
  FULL: "FULL",
  TRAILER: "TRAILER",
  BONUS: "BONUS",
} as const;

export type PodcastEpisodeType =
  (typeof PodcastEpisodeType)[keyof typeof PodcastEpisodeType];

/**
 * Kind of sensitive account action tracked on the admin "Sécurité" page.
 * LOGIN_FAILED is included alongside the account-lifecycle/credential events
 * because the instance can be exposed to the internet — a spike of failed
 * logins is the one signal that actually matters there.
 */
export const SecurityEventType = {
  USER_REGISTERED: "USER_REGISTERED",
  USER_DELETED: "USER_DELETED",
  EMAIL_CHANGED: "EMAIL_CHANGED",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  PASSWORD_RESET: "PASSWORD_RESET",
  LOGIN_FAILED: "LOGIN_FAILED",
  NEW_DEVICE_LOGIN: "NEW_DEVICE_LOGIN",
  MFA_TOTP_ENABLED: "MFA_TOTP_ENABLED",
  MFA_TOTP_DISABLED: "MFA_TOTP_DISABLED",
  MFA_EMAIL_ENABLED: "MFA_EMAIL_ENABLED",
  MFA_EMAIL_DISABLED: "MFA_EMAIL_DISABLED",
  MFA_WEBAUTHN_ADDED: "MFA_WEBAUTHN_ADDED",
  MFA_WEBAUTHN_REMOVED: "MFA_WEBAUTHN_REMOVED",
  MFA_WEBAUTHN_RENAMED: "MFA_WEBAUTHN_RENAMED",
  MFA_PASSWORDLESS_ENABLED: "MFA_PASSWORDLESS_ENABLED",
  MFA_PASSWORDLESS_DISABLED: "MFA_PASSWORDLESS_DISABLED",
  MFA_RECOVERY_CODES_REGENERATED: "MFA_RECOVERY_CODES_REGENERATED",
  // The 2nd factor fell back to a recovery code during login — signals every
  // other configured MFA method was unavailable/bypassed for this sign-in.
  MFA_RECOVERY_CODE_USED: "MFA_RECOVERY_CODE_USED",
  // A pending MfaLoginChallenge was deleted for exceeding MAX_MFA_CHALLENGE_ATTEMPTS —
  // the 2nd-factor equivalent of LOGIN_FAILED's brute-force signal.
  MFA_CHALLENGE_LOCKED: "MFA_CHALLENGE_LOCKED",
  // Too many failed identity confirmations: the session that tried was signed out.
  REAUTH_LOCKED: "REAUTH_LOCKED",
  API_KEY_CREATED: "API_KEY_CREATED",
  API_KEY_REVOKED: "API_KEY_REVOKED",
  // Revoked automatically: GitHub's secret scanning found the key in public.
  API_KEY_LEAKED: "API_KEY_LEAKED",
  // An admin took a reset link for the account, on an instance without e-mail.
  PASSWORD_RESET_LINK_ISSUED: "PASSWORD_RESET_LINK_ISSUED",
} as const;

export type SecurityEventType =
  (typeof SecurityEventType)[keyof typeof SecurityEventType];

// All social behavior is gated behind the runtime `SOCIAL_ENABLED` flag.

/**
 * How reachable a user's profile is — the "authentication" layer of visibility.
 * Acts as a cap over the per-facet audience settings (see VisibilityAudience):
 * a PRIVATE profile can never expose anything as PUBLIC.
 * - PUBLIC:  anyone can reach the profile and follow it (asymmetric).
 * - PRIVATE: content is reachable only through an accepted (reciprocal) follow.
 * - GHOST ("Figurant"): unfindable, unfollowable, activity private. The user can
 *   still consume/participate anonymously (follow public profiles, comment,
 *   react, review under a per-thread pseudonym) but is never exposed.
 */
export const ProfileAccess = {
  PUBLIC: "PUBLIC",
  PRIVATE: "PRIVATE",
  GHOST: "GHOST",
} as const;

export type ProfileAccess = (typeof ProfileAccess)[keyof typeof ProfileAccess];

/**
 * Why someone left, picked (optionally) when scheduling their account's
 * deletion. Kept with no link to the account — see `AccountDeletionFeedback`.
 */
export const AccountDeletionReason = {
  NOT_USING: "NOT_USING",
  MISSING_FEATURE: "MISSING_FEATURE",
  OTHER_SERVICE: "OTHER_SERVICE",
  PRIVACY: "PRIVACY",
  TOO_COMPLEX: "TOO_COMPLEX",
  NEW_ACCOUNT: "NEW_ACCOUNT",
  OTHER: "OTHER",
} as const;

export type AccountDeletionReason =
  (typeof AccountDeletionReason)[keyof typeof AccountDeletionReason];

/**
 * How someone heard of Loomkeep, asked once at the end of onboarding on
 * loomkeep.app.
 */
export const AcquisitionSource = {
  FRIEND: "FRIEND",
  REDDIT: "REDDIT",
  SEARCH_ENGINE: "SEARCH_ENGINE",
  YOUTUBE: "YOUTUBE",
  TIKTOK_INSTAGRAM: "TIKTOK_INSTAGRAM",
  X_BLUESKY_MASTODON: "X_BLUESKY_MASTODON",
  DISCORD: "DISCORD",
  ALTERNATIVETO_PRODUCTHUNT: "ALTERNATIVETO_PRODUCTHUNT",
  SELFHOSTED_COMMUNITY: "SELFHOSTED_COMMUNITY",
  ARTICLE_BLOG: "ARTICLE_BLOG",
  OTHER: "OTHER",
} as const;

export type AcquisitionSource =
  (typeof AcquisitionSource)[keyof typeof AcquisitionSource];

/** Who an instance is for, in the survey asked of a self-host's administrator. */
export const SurveyAudience = {
  SELF: "SELF",
  FAMILY: "FAMILY",
  FRIENDS: "FRIENDS",
  COMMUNITY: "COMMUNITY",
} as const;

export type SurveyAudience =
  (typeof SurveyAudience)[keyof typeof SurveyAudience];

/** Where an instance runs. */
export const SurveyHosting = {
  NAS: "NAS",
  RASPBERRY_PI: "RASPBERRY_PI",
  HOME_SERVER: "HOME_SERVER",
  VPS: "VPS",
  OTHER: "OTHER",
} as const;

export type SurveyHosting = (typeof SurveyHosting)[keyof typeof SurveyHosting];

/** Why someone hosts Loomkeep themselves; several may apply. */
export const SurveyReason = {
  PRIVACY: "PRIVACY",
  OWN_DATA: "OWN_DATA",
  FREE: "FREE",
  LEARNING: "LEARNING",
  NO_ALTERNATIVE: "NO_ALTERNATIVE",
} as const;

export type SurveyReason = (typeof SurveyReason)[keyof typeof SurveyReason];

/** What an instance's members track; several may apply. */
export const SurveyMedia = {
  VIDEO: "VIDEO",
  GAMES: "GAMES",
  BOOKS: "BOOKS",
  MUSIC: "MUSIC",
} as const;

export type SurveyMedia = (typeof SurveyMedia)[keyof typeof SurveyMedia];

/** What an instance's members tracked with before; several may apply. */
export const SurveyPreviousTool = {
  TRAKT: "TRAKT",
  SIMKL: "SIMKL",
  LETTERBOXD: "LETTERBOXD",
  TV_TIME: "TV_TIME",
  GOODREADS: "GOODREADS",
  STORYGRAPH: "STORYGRAPH",
  BACKLOGGD: "BACKLOGGD",
  SPREADSHEET: "SPREADSHEET",
  NONE: "NONE",
  OTHER: "OTHER",
} as const;

export type SurveyPreviousTool =
  (typeof SurveyPreviousTool)[keyof typeof SurveyPreviousTool];

/**
 * Who may see a given passive-content facet — the "authorization" layer.
 * Ordered NONE < FRIENDS < PUBLIC; the effective audience is capped by
 * ProfileAccess (a PRIVATE profile tops out at FRIENDS).
 */
export const VisibilityAudience = {
  PUBLIC: "PUBLIC",
  FRIENDS: "FRIENDS",
  NONE: "NONE",
} as const;

export type VisibilityAudience =
  (typeof VisibilityAudience)[keyof typeof VisibilityAudience];

/**
 * The passive-content facets whose visibility a user tunes per domain. Kept
 * deliberately coarse (2 facets) to keep the privacy screen legible; can be
 * split later without breaking the model.
 * - LIBRARY:  presence + status + progress + favorites for that domain.
 * - ACTIVITY: appearance in the activity feed for that domain.
 * Published content (reviews, comments) is NOT a facet — reviews carry their
 * own explicit scope, comments are public by nature.
 */
export const VisibilityFacet = {
  LIBRARY: "LIBRARY",
  ACTIVITY: "ACTIVITY",
} as const;

export type VisibilityFacet =
  (typeof VisibilityFacet)[keyof typeof VisibilityFacet];

/**
 * Whom the owner of a profile can preview it as, sent in
 * PROFILE_PREVIEW_HEADER. There is no "follower" view: a follower who isn't
 * a friend sees what a stranger sees.
 */
export const ProfilePreviewAudience = {
  STRANGER: "STRANGER",
  FRIEND: "FRIEND",
} as const;

export type ProfilePreviewAudience =
  (typeof ProfilePreviewAudience)[keyof typeof ProfilePreviewAudience];

export const PROFILE_PREVIEW_HEADER = "X-Profile-Preview";

/**
 * State of a directed follow. A follow of a PUBLIC profile is ACCEPTED at once;
 * a follow of a PRIVATE profile is PENDING until the followee approves it.
 */
export const FollowStatus = {
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
} as const;

export type FollowStatus = (typeof FollowStatus)[keyof typeof FollowStatus];

/**
 * What a review, a comment thread, a list item or a chat card targets: a work
 * of one of the four domains, or (media only) one of its seasons/episodes.
 */
export const WorkTargetType = {
  MEDIA: "MEDIA",
  SEASON: "SEASON",
  EPISODE: "EPISODE",
  GAME: "GAME",
  BOOK: "BOOK",
  MUSIC: "MUSIC",
  PODCAST: "PODCAST",
} as const;

export type WorkTargetType =
  (typeof WorkTargetType)[keyof typeof WorkTargetType];

/**
 * A review's own audience, chosen at publication (there is no PRIVATE — a
 * review is at least FRIENDS). The effect is only felt when social is enabled;
 * self-host keeps rating locally with nothing exposed. Reading others' reviews
 * and this audience are gated by the social flag.
 */
export const ReviewVisibility = {
  FRIENDS: "FRIENDS",
  PUBLIC: "PUBLIC",
} as const;

export type ReviewVisibility =
  (typeof ReviewVisibility)[keyof typeof ReviewVisibility];

/**
 * How spoiler-tagged reviews and comments are masked for the reader by
 * default. AUTO keeps today's per-context behaviour (episodes/seasons/works
 * already finished reveal automatically, everything else stays masked
 * behind a click) — this preference only ever narrows or widens that, it
 * never needs updating when a new context adds its own progress signal.
 */
export const SpoilerSensitivity = {
  AUTO: "AUTO",
  ALWAYS_HIDDEN: "ALWAYS_HIDDEN",
  ALWAYS_REVEALED: "ALWAYS_REVEALED",
} as const;

export type SpoilerSensitivity =
  (typeof SpoilerSensitivity)[keyof typeof SpoilerSensitivity];

/**
 * A vote cast on someone else's review — Reddit-style, one active vote per
 * (user, review). Never shown attributed to a voter; only the aggregate
 * score and the viewer's own vote are ever surfaced.
 */
export const ReviewVoteValue = {
  UP: "UP",
  DOWN: "DOWN",
} as const;

export type ReviewVoteValue =
  (typeof ReviewVoteValue)[keyof typeof ReviewVoteValue];

/** Fixed reaction set accepted by the API and client. */
export const Emote = {
  LIKE: "LIKE",
  LOVE: "LOVE",
  LAUGH: "LAUGH",
  WOW: "WOW",
  SAD: "SAD",
  DISLIKE: "DISLIKE",
} as const;

export type Emote = (typeof Emote)[keyof typeof Emote];

/** What a report targets. */
export const ReportTargetType = {
  COMMENT: "COMMENT",
  REVIEW: "REVIEW",
  USER: "USER",
  LIST: "LIST",
  MESSAGE: "MESSAGE",
} as const;

export type ReportTargetType =
  (typeof ReportTargetType)[keyof typeof ReportTargetType];

/** Lifecycle of a report in the admin moderation queue. */
export const ReportStatus = {
  PENDING: "PENDING",
  RESOLVED: "RESOLVED",
  DISMISSED: "DISMISSED",
} as const;

export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

/**
 * The restrictive measures actually implemented (see ModerationDecision and
 * CGU §9). Keep this in lockstep with what the CGU list: DSA art. 14 requires
 * the CGU to describe exactly what the code can do, not more.
 */
export const ModerationMeasure = {
  COMMENT_REMOVED: "COMMENT_REMOVED",
  MESSAGE_REMOVED: "MESSAGE_REMOVED",
  REVIEW_REMOVED: "REVIEW_REMOVED",
  LIST_REMOVED: "LIST_REMOVED",
  LIST_EDITED: "LIST_EDITED",
  AVATAR_REMOVED: "AVATAR_REMOVED",
  BIO_CLEARED: "BIO_CLEARED",
  DISPLAY_NAME_CHANGED: "DISPLAY_NAME_CHANGED",
  ACCOUNT_SUSPENDED: "ACCOUNT_SUSPENDED",
  ACCOUNT_DELETED: "ACCOUNT_DELETED",
} as const;

export type ModerationMeasure =
  (typeof ModerationMeasure)[keyof typeof ModerationMeasure];

/**
 * DSA art. 17(3)(d): whether the measure is grounded in the content's
 * alleged illegality (point a) or in a breach of the CGU (point b).
 */
export const ModerationLegalBasis = {
  ILLEGAL_CONTENT: "ILLEGAL_CONTENT",
  TOS_BREACH: "TOS_BREACH",
} as const;

export type ModerationLegalBasis =
  (typeof ModerationLegalBasis)[keyof typeof ModerationLegalBasis];

/**
 * Top-level reason bucket for a report, chosen before a precise ReportMotif.
 * Shared by every ReportTargetType; REPORT_CATEGORY_TARGETS narrows the few
 * that only make sense for some of them. OTHER skips the motif step: the
 * free-text `reason` carries the detail.
 */
export const ReportCategory = {
  SPAM: "SPAM",
  ILLEGAL_CONTENT: "ILLEGAL_CONTENT",
  HARASSMENT: "HARASSMENT",
  HATE_SPEECH: "HATE_SPEECH",
  SEXUAL_CONTENT: "SEXUAL_CONTENT",
  VIOLENCE: "VIOLENCE",
  MINOR_ENDANGERMENT: "MINOR_ENDANGERMENT",
  SPOILER: "SPOILER",
  IMPERSONATION: "IMPERSONATION",
  MISINFORMATION: "MISINFORMATION",
  STOLEN_CONTENT: "STOLEN_CONTENT",
  MISLEADING_REVIEW: "MISLEADING_REVIEW",
  NONCOMPLIANT_ACCOUNT: "NONCOMPLIANT_ACCOUNT",
  OTHER: "OTHER",
} as const;

export type ReportCategory =
  (typeof ReportCategory)[keyof typeof ReportCategory];

/** Precise reason within a ReportCategory. OTHER has no motif — see above. */
export const ReportMotif = {
  SPAM_PROMOTIONAL: "SPAM_PROMOTIONAL",
  SPAM_SUSPICIOUS_LINK: "SPAM_SUSPICIOUS_LINK",
  SPAM_REPEATED: "SPAM_REPEATED",
  ILLEGAL_PIRACY_LINK: "ILLEGAL_PIRACY_LINK",
  ILLEGAL_TERRORISM: "ILLEGAL_TERRORISM",
  ILLEGAL_DEFAMATION: "ILLEGAL_DEFAMATION",
  ILLEGAL_OTHER: "ILLEGAL_OTHER",
  HARASSMENT_INSULTS: "HARASSMENT_INSULTS",
  HARASSMENT_THREATS: "HARASSMENT_THREATS",
  HARASSMENT_STALKING: "HARASSMENT_STALKING",
  HARASSMENT_DOXXING: "HARASSMENT_DOXXING",
  HATE_RACISM: "HATE_RACISM",
  HATE_SEXISM_LGBTQ: "HATE_SEXISM_LGBTQ",
  HATE_OTHER: "HATE_OTHER",
  SEXUAL_EXPLICIT: "SEXUAL_EXPLICIT",
  VIOLENCE_GRAPHIC: "VIOLENCE_GRAPHIC",
  MINOR_ENDANGERMENT_CONTENT: "MINOR_ENDANGERMENT_CONTENT",
  MINOR_ENDANGERMENT_SOLICITATION: "MINOR_ENDANGERMENT_SOLICITATION",
  SPOILER_UNTAGGED: "SPOILER_UNTAGGED",
  IMPERSONATION_REAL_PERSON: "IMPERSONATION_REAL_PERSON",
  MISINFORMATION_FALSE_FACT: "MISINFORMATION_FALSE_FACT",
  STOLEN_CONTENT_PLAGIARIZED: "STOLEN_CONTENT_PLAGIARIZED",
  STOLEN_CONTENT_IMAGE: "STOLEN_CONTENT_IMAGE",
  MISLEADING_REVIEW_MANIPULATION: "MISLEADING_REVIEW_MANIPULATION",
  MISLEADING_REVIEW_OFF_TOPIC: "MISLEADING_REVIEW_OFF_TOPIC",
  ACCOUNT_BOT: "ACCOUNT_BOT",
  ACCOUNT_UNDERAGE: "ACCOUNT_UNDERAGE",
  ACCOUNT_BAN_EVASION: "ACCOUNT_BAN_EVASION",
  ACCOUNT_MANIPULATION: "ACCOUNT_MANIPULATION",
} as const;

export type ReportMotif = (typeof ReportMotif)[keyof typeof ReportMotif];

/**
 * The part of a profile a USER report is about, picked before the category:
 * it narrows the categories to the ones that can happen there, and tells the
 * moderator which measure fits.
 */
export const ReportProfilePart = {
  NAME: "NAME",
  PHOTO: "PHOTO",
  BIO: "BIO",
  BEHAVIOUR: "BEHAVIOUR",
} as const;

export type ReportProfilePart =
  (typeof ReportProfilePart)[keyof typeof ReportProfilePart];

/**
 * A list's kind: RANKED shows explicit rank order (drag-to-reorder, "top
 * 10"), COLLECTION is an unordered grid. Same storage (items + position)
 * either way — the front adapts its rendering per kind.
 */
export const ListKind = {
  RANKED: "RANKED",
  COLLECTION: "COLLECTION",
} as const;

export type ListKind = (typeof ListKind)[keyof typeof ListKind];

/**
 * A list's own explicit audience — mirrors Review's own-scope pattern, not
 * the per-domain VisibilitySetting facets (a list isn't tied to one domain).
 * Unlike ReviewVisibility, PRIVATE exists here: a list defaults to it.
 */
export const ListVisibility = {
  PRIVATE: "PRIVATE",
  FRIENDS: "FRIENDS",
  PUBLIC: "PUBLIC",
} as const;

export type ListVisibility =
  (typeof ListVisibility)[keyof typeof ListVisibility];

/**
 * Every source of XP the app can credit. Mirrors XpEntry.reason, a String
 * column so new reasons need no migration. See `xp-rules.ts` for the amount,
 * daily cap and source table backing each one. `ADMIN_ADJUSTMENT` has no
 * automatic caller by design — it exists so an admin can correct a total by
 * hand.
 */
export const XpReason = {
  EPISODE_WATCHED: "EPISODE_WATCHED",
  MOVIE_WATCHED: "MOVIE_WATCHED",
  MOVIE_REPLAYED: "MOVIE_REPLAYED",
  SEASON_COMPLETED: "SEASON_COMPLETED",
  SERIES_COMPLETED: "SERIES_COMPLETED",
  GAME_FINISHED: "GAME_FINISHED",
  GAME_REPLAYED: "GAME_REPLAYED",
  BOOK_FINISHED: "BOOK_FINISHED",
  BOOK_REPLAYED: "BOOK_REPLAYED",
  SESSION_DAY_LOGGED: "SESSION_DAY_LOGGED",
  ALBUM_LISTENED: "ALBUM_LISTENED",
  ALBUM_RELISTENED: "ALBUM_RELISTENED",
  PODCAST_EPISODE_LISTENED: "PODCAST_EPISODE_LISTENED",
  PODCAST_COMPLETED: "PODCAST_COMPLETED",
  WORK_ADDED: "WORK_ADDED",
  DOMAIN_STARTED: "DOMAIN_STARTED",
  WORK_RATED: "WORK_RATED",
  REVIEW_WRITTEN: "REVIEW_WRITTEN",
  REVIEW_DETAILED: "REVIEW_DETAILED",
  COMMENT_POSTED: "COMMENT_POSTED",
  REVIEW_VOTE_RECEIVED: "REVIEW_VOTE_RECEIVED",
  COMMENT_REACTION_RECEIVED: "COMMENT_REACTION_RECEIVED",
  LIST_CREATED: "LIST_CREATED",
  IMPORT_COMPLETED: "IMPORT_COMPLETED",
  PROFILE_COMPLETED: "PROFILE_COMPLETED",
  ACHIEVEMENT_UNLOCKED: "ACHIEVEMENT_UNLOCKED",
  SAGA_COMPLETED: "SAGA_COMPLETED",
  READING_GOAL_REACHED: "READING_GOAL_REACHED",
  ADMIN_ADJUSTMENT: "ADMIN_ADJUSTMENT",
} as const;

export type XpReason = (typeof XpReason)[keyof typeof XpReason];
