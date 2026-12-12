import type {
  AccountDeletionReason,
  Domain,
  Emote,
  FollowStatus,
  ListKind,
  ListVisibility,
  ModerationLegalBasis,
  ModerationMeasure,
  Plan,
  ReportCategory,
  ReportMotif,
  ReportStatus,
  ReportTargetType,
  ReviewVisibility,
  ReviewVoteValue,
  SecurityEventType,
  VisibilityAudience,
  VisibilityFacet,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import type { LoanDirection } from "@prisma/client";

import type { DataExportBookEntry } from "../books/book-export.types";
import type { DataExportGameEntry } from "../games/game-export.types";
import type {
  DataExportEntry,
  DataExportWatch,
} from "../media/media-export.types";
import type { DataExportMusicEntry } from "../music/music-export.types";
import type { SavedViewResponseDto } from "../saved-views/dto/saved-view.dto";
import type { UserResponseDto } from "../users/dto/user-response.dto";

export interface DataExportNotification {
  type: string;
  title: string;
  body: string | null;
  url: string | null;
  /** Kind-specific extras (episode airDate, social actor identity…). */
  data: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

export interface DataExportReview {
  targetType: WorkTargetType;
  targetId: string;
  /** Best-effort title of the reviewed work; null when it can't be resolved. */
  targetTitle: string | null;
  rating: number;
  text: string | null;
  visibility: ReviewVisibility;
  createdAt: string;
  updatedAt: string;
  revisions: { rating: number; text: string | null; createdAt: string }[];
}

export interface DataExportReviewVote {
  targetType: WorkTargetType;
  targetId: string;
  value: ReviewVoteValue;
  createdAt: string;
}

export interface DataExportComment {
  targetType: WorkTargetType;
  targetId: string;
  parentId: string | null;
  text: string | null;
  spoilerTag: boolean;
  edited: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataExportActivityReaction {
  eventId: string;
  emote: Emote;
  createdAt: string;
}

export interface DataExportCommentReaction {
  commentId: string;
  emote: Emote;
  createdAt: string;
}

/** A work card a message carried. */
export interface DataExportMessageWork {
  title: string;
  href: string;
}

export interface DataExportMessage {
  mine: boolean;
  text: string | null;
  spoiler: boolean;
  edited: boolean;
  deletedAt: string | null;
  createdAt: string;
  forwarded: boolean;
  /** When the message this one answers was sent. */
  replyToSentAt: string | null;
  works: DataExportMessageWork[];
  /** This account's reaction to it. */
  myReaction: Emote | null;
  /** The poll it carried, with this account's vote. */
  poll: DataExportMessagePoll | null;
}

export interface DataExportMessagePoll {
  question: string;
  options: string[];
  /** The option this account voted for. */
  myVote: string | null;
}

/** A private conversation, with what both members wrote in it. */
export interface DataExportConversation {
  peerUsername: string | null;
  muted: boolean;
  messages: DataExportMessage[];
}

export interface DataExportListItem {
  targetType: WorkTargetType;
  targetId: string;
  position: number;
  addedAt: string;
  note: string | null;
}

export interface DataExportList {
  title: string;
  description: string | null;
  kind: ListKind;
  visibility: ListVisibility;
  createdAt: string;
  updatedAt: string;
  items: DataExportListItem[];
}

export interface DataExportListMembership {
  listTitle: string;
  listOwnerUsername: string;
  createdAt: string;
}

export interface DataExportFollow {
  username: string;
  status: FollowStatus;
  createdAt: string;
}

export interface DataExportBlock {
  username: string;
  createdAt: string;
}

export interface DataExportReport {
  targetType: ReportTargetType;
  category: ReportCategory | null;
  motif: ReportMotif | null;
  reason: string | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DataExportModerationDecision {
  measure: ModerationMeasure;
  targetType: ReportTargetType;
  legalBasis: ModerationLegalBasis;
  reasonCategory: ReportCategory | null;
  reasonMotif: ReportMotif | null;
  reasonText: string;
  /** The removed content itself, when the measure was a takedown. */
  contentSnapshot: string | null;
  decidedAt: string;
}

export interface DataExportSecurityEvent {
  type: SecurityEventType;
  identifier: string;
  detail: string | null;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
}

/** What `account` doesn't carry: consents, account history, the photo itself. */
export interface DataExportAccountRecord {
  termsAcceptedAt: string | null;
  ageCertifiedAt: string | null;
  newsletterOptInAt: string | null;
  newsletterOptOutAt: string | null;
  lastActiveAt: string | null;
  suspendedUntil: string | null;
  equippedBadgeKeys: string[];
  /** The free text given with the `OTHER` acquisition source. */
  acquisitionSourceOther: string | null;
  avatar: { mimeType: string; base64: string } | null;
  /** An email change asked for and not confirmed yet. */
  pendingEmailChange: { newEmail: string; expiresAt: string } | null;
  /** The invitation the account signed up with. */
  invitation: { label: string | null; invitedBy: string | null } | null;
  /** Signs in with a passkey alone, without its password. */
  passwordlessEnabled: boolean;
  /** When a deletion asked for is due, if one is scheduled. */
  deletionScheduledFor: string | null;
  deletionReason: AccountDeletionReason | null;
}

/** A work's discussion as this account follows it. */
export interface DataExportCommentThread {
  targetType: WorkTargetType;
  targetId: string;
  lastReadAt: string | null;
  muted: boolean;
  pinned: boolean;
  unfollowed: boolean;
}

/**
 * A comment of someone else's that names this account: where and when, not
 * its text nor its author, which are theirs.
 */
export interface DataExportMention {
  targetType: WorkTargetType;
  targetId: string;
  commentId: string;
  mentionedAt: string;
}

/** A report about this account's content: never who sent it nor their words. */
export interface DataExportReportAboutMe {
  targetType: ReportTargetType;
  category: ReportCategory | null;
  motif: ReportMotif | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
}

/** A loan of a library entry, returned or not. */
export interface DataExportLoan {
  domain: Domain;
  title: string;
  direction: LoanDirection;
  person: string | null;
  since: string | null;
  returnedAt: string | null;
}

/** A work this account added to a list it doesn't own. */
export interface DataExportListItemAdded {
  listTitle: string;
  listOwnerUsername: string;
  targetType: WorkTargetType;
  targetId: string;
  addedAt: string;
}

/** The session timer running when the export was made. */
export interface DataExportSessionTimer {
  domain: Domain;
  /** The game or book it times. */
  title: string | null;
  startedAt: string;
  pausedAt: string | null;
  accumulatedSeconds: number;
}

/** A signed-in session — never its token. */
export interface DataExportSession {
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

/** A work swiped "not seen" on the starter deck (UX-09), never dealt again. */
export interface DataExportStarterSkip {
  kind: string;
  sourceId: string;
  createdAt: string;
}

/** How many starter deck lots of a domain the user played to the end. */
export interface DataExportStarterLots {
  domain: string;
  finished: number;
}

/** A shared list whose notifications are muted. */
export interface DataExportListMute {
  listTitle: string;
  mutedAt: string;
}

export interface DataExportActivity {
  type: string;
  domain: string;
  title: string;
  href: string | null;
  createdAt: string;
}

export interface DataExportProgression {
  xp: number;
  xpEntries: {
    reason: string;
    amount: number;
    createdAt: string;
    revokedAt: string | null;
  }[];
  achievements: { key: string; unlockedAt: string }[];
}

/** A personal API key — never its secret. */
export interface DataExportApiKey {
  name: string;
  suffix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

/** A passkey — never its key material. */
export interface DataExportPasskey {
  name: string;
  deviceType: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** A browser that receives push notifications — never its endpoint or keys. */
export interface DataExportPushSubscription {
  userAgent: string | null;
  createdAt: string;
}

export interface DataExportDevice {
  deviceKey: string;
  userAgent: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface DataExportVisibilitySetting {
  domain: Domain;
  facet: VisibilityFacet;
  audience: VisibilityAudience;
}

export interface DataExportEntitlement {
  plan: Plan;
  source: string | null;
  grantedAt: string | null;
  expiresAt: string | null;
  overrides: Record<string, unknown>;
}

export interface DataExportSubscription {
  provider: string;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataExportReadingGoal {
  year: number;
  target: number;
  createdAt: string;
  updatedAt: string;
}

/** What the user said they pay each month for one streaming service. */
export interface DataExportSubscriptionPrice {
  /** TMDB watch provider id. */
  providerId: number;
  amountMinor: number;
  currency: string;
  updatedAt: string;
}

export interface DataExportImportRun {
  sourceId: string;
  status: string;
  itemCount: number;
  overwrite: boolean;
  summary: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string;
}

/** Full portable dump of everything the account holds (GDPR "download my data"). */
export interface UserDataExportDto {
  /** ISO datetime the export was produced. */
  exportedAt: string;
  account: UserResponseDto;
  accountRecord: DataExportAccountRecord;
  library: DataExportEntry[];
  episodeWatches: DataExportWatch[];
  games: DataExportGameEntry[];
  books: DataExportBookEntry[];
  music: DataExportMusicEntry[];
  /**
   * Reserved for the planned podcasts domain (see `Domain.PODCASTS`). Present in
   * the schema now so the export shape is stable before the domain ships;
   * always an empty array until then.
   */
  podcasts: never[];
  /** Reserved for the planned board-games domain (see `Domain.BOARDGAMES`); always empty until it ships. */
  boardGames: never[];
  notifications: DataExportNotification[];
  reviews: DataExportReview[];
  reviewVotes: DataExportReviewVote[];
  comments: DataExportComment[];
  commentReactions: DataExportCommentReaction[];
  activityReactions: DataExportActivityReaction[];
  conversations: DataExportConversation[];
  lists: DataExportList[];
  listMemberships: DataExportListMembership[];
  follows: { following: DataExportFollow[]; followers: DataExportFollow[] };
  // Users this account blocked. Who blocked *this* account is deliberately
  // excluded — blocking is designed to be silent so the blocked party never
  // learns of it (see the Block model in prisma/schema/social.prisma).
  blocks: { blocking: DataExportBlock[] };
  reports: DataExportReport[];
  moderationDecisions: DataExportModerationDecision[];
  securityEvents: DataExportSecurityEvent[];
  devices: DataExportDevice[];
  visibilitySettings: DataExportVisibilitySetting[];
  entitlement: DataExportEntitlement;
  subscriptions: DataExportSubscription[];
  readingGoals: DataExportReadingGoal[];
  subscriptionPrices: DataExportSubscriptionPrice[];
  importRuns: DataExportImportRun[];
  /** With their ids: a home widget of `account.homeLayout` refers to one by it. */
  savedViews: SavedViewResponseDto[];
  starterSkips: DataExportStarterSkip[];
  starterLots: DataExportStarterLots[];
  activity: DataExportActivity[];
  progression: DataExportProgression;
  apiKeys: DataExportApiKey[];
  passkeys: DataExportPasskey[];
  pushSubscriptions: DataExportPushSubscription[];
  listItemsAdded: DataExportListItemAdded[];
  sessionTimer: DataExportSessionTimer | null;
  sessions: DataExportSession[];
  listMutes: DataExportListMute[];
  commentThreads: DataExportCommentThread[];
  mentions: DataExportMention[];
  reportsAboutMe: DataExportReportAboutMe[];
  loans: DataExportLoan[];
}

/**
 * Flat, per-domain CSV export meant for migrating to another tool (as opposed
 * to `UserDataExportDto`, the nested GDPR dump) — one row per library entry.
 */
export interface CsvExportDto {
  csv: string;
}
