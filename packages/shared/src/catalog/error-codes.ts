// String-literal const object instead of a TS enum — same convention as
// enums.ts — so the values survive as plain strings across the API boundary.
// Naming: `domain.reason`, snake_case, so the i18n key is derivable
// mechanically via errorCodeToMessageKey() below.

export const ErrorCode = {
  // auth
  AuthMfaRequired: "auth.mfa_required",
  AuthAccountNotFound: "auth.account_not_found",
  AuthEmailAlreadyExists: "auth.email_already_exists",
  AuthRegistrationDisabled: "auth.registration_disabled",
  AuthTermsRequired: "auth.terms_required",
  AuthAntiBotVerificationFailed: "auth.anti_bot_verification_failed",
  AuthPasswordBreached: "auth.password_breached",
  AuthInvalidVerificationToken: "auth.invalid_verification_token",
  AuthAlreadyVerified: "auth.already_verified",
  AuthInvalidCredentials: "auth.invalid_credentials",
  /** A moderation suspension is in force; `params.until` is its ISO end. */
  AuthAccountSuspended: "auth.account_suspended",
  AuthInvalidMfaChallenge: "auth.invalid_mfa_challenge",
  AuthMfaTooManyAttempts: "auth.mfa_too_many_attempts",
  /** Three challenges of this account locked within an hour: codes are refused for 15 minutes. */
  AuthMfaAccountLocked: "auth.mfa_account_locked",
  /** Five failed passwords on this account lately: the next try waits (`retryAfterSeconds`). */
  AuthLoginSlowedDown: "auth.login_slowed_down",
  AuthMfaInvalidCode: "auth.mfa_invalid_code",
  AuthInvalidRefreshToken: "auth.invalid_refresh_token",
  // Another tab rotated this refresh token a moment ago: its cookies are
  // already the new ones, nothing to sign in again for.
  AuthRefreshSuperseded: "auth.refresh_superseded",
  AuthInvalidResetToken: "auth.invalid_reset_token",
  AuthMfaTotpNotInProgress: "auth.mfa_totp_not_in_progress",
  AuthMfaTotpAlreadyEnabled: "auth.mfa_totp_already_enabled",
  AuthCurrentPasswordIncorrect: "auth.current_password_incorrect",
  // A sensitive action asked for a confirmation this session doesn't have, or
  // has had for too long (see RecentAuthGuard).
  AuthReauthRequired: "auth.reauth_required",
  // Too many failed confirmations: the session was signed out.
  AuthReauthTooManyAttempts: "auth.reauth_too_many_attempts",
  // The authenticator app's code was already used, at sign-in or a confirmation.
  AuthTotpCodeReused: "auth.totp_code_reused",
  AuthMissingAccessToken: "auth.missing_access_token",
  AuthInvalidAccessToken: "auth.invalid_access_token",
  AuthMissingExceptParam: "auth.missing_except_param",
  AuthWebauthnChallengeExpired: "auth.webauthn_challenge_expired",
  AuthWebauthnVerificationFailed: "auth.webauthn_verification_failed",
  AuthWebauthnCredentialNotFound: "auth.webauthn_credential_not_found",
  AuthPasswordlessRequiresCredential: "auth.passwordless_requires_credential",
  AuthInvalidInvitation: "auth.invalid_invitation",
  AuthInvitationExpired: "auth.invitation_expired",
  AuthInvitationEmailMismatch: "auth.invitation_email_mismatch",
  AuthInvalidApiKey: "auth.invalid_api_key",
  AuthApiKeyForbidden: "auth.api_key_forbidden",
  // A write with the session cookie from an origin other than the web app.
  AuthOriginRefused: "auth.origin_refused",

  // api keys
  ApiKeyNotFound: "api_key.not_found",
  ApiKeyLimitReached: "api_key.limit_reached",
  ApiKeyExpiryInPast: "api_key.expiry_in_past",
  ApiRateLimited: "api.rate_limited",
  ApiDisabled: "api.disabled",
  SecretScanningUnauthorized: "api.secret_scanning_unauthorized",

  // admin
  AdminCacheItemNotFound: "admin.cache_item_not_found",
  AdminCacheResyncFailed: "admin.cache_resync_failed",
  AdminCacheItemReferenced: "admin.cache_item_referenced",
  AdminCacheItemHasContent: "admin.cache_item_has_content",
  AdminEmailTemplateNotFound: "admin.email_template_not_found",
  AdminSmtpNotConfigured: "admin.smtp_not_configured",
  AdminUnknownJob: "admin.unknown_job",
  AdminJobAlreadyRunning: "admin.job_already_running",
  AdminAccountNotFound: "admin.account_not_found",
  AdminReportNotFound: "admin.report_not_found",
  AdminSettingLockedByEnv: "admin.setting_locked_by_env",
  AdminNoDomainLeft: "admin.no_domain_left",
  AdminResetLinkMailConfigured: "admin.reset_link_mail_configured",
  AdminCannotSelfDemote: "admin.cannot_self_demote",
  AdminCannotSelfDelete: "admin.cannot_self_delete",
  AdminForbidden: "admin.forbidden",
  AdminBackupNotFound: "admin.backup_not_found",
  AdminBackupNotOrphan: "admin.backup_not_orphan",
  AdminBackupIncomplete: "admin.backup_incomplete",
  AdminMisconfigured: "admin.misconfigured",
  AdminUnauthorized: "admin.unauthorized",
  AdminInvitationNotFound: "admin.invitation_not_found",
  AdminInvitationEmailRegistered: "admin.invitation_email_registered",
  AdminInvitationAlreadyPending: "admin.invitation_already_pending",
  AdminInvitationNotRenewable: "admin.invitation_not_renewable",
  // A self-host answering the self-hosted instances' ping, which only the
  // hosted instance receives.
  AdminInstancePingsNotReceived: "admin.instance_pings_not_received",

  // The "Thanks for hosting Loomkeep" survey: only a self-host asks it, and
  // only the hosted instance receives its answers.
  AdminSurveyUnavailable: "admin.survey_unavailable",
  AdminSurveyAlreadyAnswered: "admin.survey_already_answered",
  AdminSurveyNotSent: "admin.survey_not_sent",
  AdminSurveysNotReceived: "admin.surveys_not_received",

  // The announcement strip: a maintenance window or a text it cannot show.
  AdminAnnouncementInvalid: "admin.announcement_invalid",

  // comments
  CommentUnknownTargetType: "comment.unknown_target_type",
  CommentParentNotFound: "comment.parent_not_found",
  CommentNotFound: "comment.not_found",
  CommentForbidden: "comment.forbidden",
  CommentParticipationRequiresLibrary: "comment.participation_requires_library",
  CommentInteractionBlocked: "comment.interaction_blocked",

  // chat
  ChatFeatureDisabled: "chat.feature_disabled",
  /** Messages only go between two accounts that follow each other. */
  ChatNotFriends: "chat.not_friends",
  ChatConversationNotFound: "chat.conversation_not_found",
  ChatMessageNotFound: "chat.message_not_found",
  ChatForbidden: "chat.forbidden",
  /** The conversation stays readable, but nobody can write in it anymore. */
  ChatReadOnly: "chat.read_only",
  /** The attached work isn't a page Loomkeep knows, or is an 18+ title. */
  ChatWorkNotFound: "chat.work_not_found",
  /** `/review` attaches one of the author's own reviews, and only those. */
  ChatReviewNotFound: "chat.review_not_found",
  /** The list attached with `/list` isn't one both members may see. */
  ChatListNotShareable: "chat.list_not_shareable",
  /** The /poll option voted for isn't one of the message's. */
  ChatPollOptionNotFound: "chat.poll_option_not_found",
  /** The saga shared with /saga isn't one Loomkeep knows. */
  ChatSagaNotFound: "chat.saga_not_found",
  /** The work sent with /pick isn't in the pile it was drawn from. */
  ChatPickNotInPile: "chat.pick_not_in_pile",
  /** /where is about films and series: the work given isn't one. */
  ChatWhereNotVideo: "chat.where_not_video",
  /** A conversation keeps a limited number of pinned messages. */
  ChatPinLimit: "chat.pin_limit",
  /** A message goes forward to other conversations, not back to its own. */
  ChatForwardToOrigin: "chat.forward_to_origin",

  // lists
  ListInvalidMembershipTarget: "lists.invalid_membership_target",
  ListNotFound: "lists.not_found",
  ListOwnerOnlyVisibility: "lists.owner_only_visibility",
  ListForbidden: "lists.forbidden",
  ListItemNotFound: "lists.item_not_found",
  ListItemAlreadyExists: "lists.item_already_exists",
  ListItemLimitReached: "lists.item_limit_reached",
  ListWorkNotFound: "lists.work_not_found",
  ListReorderMismatch: "lists.reorder_mismatch",
  ListStale: "lists.stale",
  ListCannotAddSelf: "lists.cannot_add_self",
  ListMemberAlreadyEditor: "lists.member_already_editor",
  ListMemberNotFriend: "lists.member_not_friend",
  ListMembershipNotFound: "lists.membership_not_found",

  // mail
  /** The mail server refused or couldn't take an email the user is waiting on. */
  MailSendFailed: "mail.send_failed",

  // newsletter
  NewsletterWebhookInvalidPayload: "newsletter.webhook_invalid_payload",
  NewsletterInvalidUnsubscribeLink: "newsletter.invalid_unsubscribe_link",
  NewsletterSendNotFound: "newsletter.send_not_found",
  NewsletterWebhookUnauthorized: "newsletter.webhook_unauthorized",

  // notifications
  NotificationNotFound: "notifications.not_found",
  NotificationPushEndpointTaken: "notifications.push_endpoint_taken",
  NotificationActionInvalid: "notifications.action_invalid",

  // home-screen widgets (Android app)
  HomeScreenWidgetTokenInvalid: "home_screen_widgets.token_invalid",

  // reports
  ContactUnavailable: "contact.unavailable",
  ContactSendFailed: "contact.send_failed",
  ReportReasonRequired: "reports.reason_required",
  ReportInvalidMotif: "reports.invalid_motif",
  ReportNotFound: "reports.not_found",
  ReportAlreadyFiled: "reports.already_filed",
  ReportCannotReportOwnContent: "reports.cannot_report_own_content",

  // reviews
  ReviewUnknownTargetType: "reviews.unknown_target_type",
  ReviewNotFound: "reviews.not_found",
  ReviewTargetNotFound: "reviews.target_not_found",
  UserExportTooSoon: "users.export_too_soon",
  ReviewCannotVoteSelf: "reviews.cannot_vote_self",

  // social
  SocialCannotFollowSelf: "social.cannot_follow_self",
  SocialGhostPublicOnly: "social.ghost_public_only",
  SocialUnblockFirst: "social.unblock_first",
  SocialFollowRequestNotFound: "social.follow_request_not_found",
  SocialCannotBlockSelf: "social.cannot_block_self",
  SocialFeatureDisabled: "social.feature_disabled",
  SocialActivityFeedUnavailable: "social.activity_feed_unavailable",
  SocialActivityNotFound: "social.activity_not_found",
  SocialCannotReactSelf: "social.cannot_react_self",

  // stats
  StatsRatingOrDecadeOnly: "stats.rating_or_decade_only",
  StatsInvalidRating: "stats.invalid_rating",
  StatsInvalidDecade: "stats.invalid_decade",
  StatsRatingOrDecadeRequired: "stats.rating_or_decade_required",

  // ee — the commercially licensed features (LICENSE-EE)
  EeUnlicensed: "ee.unlicensed",

  // library — entry/replay codes are shared across media/games/books/music,
  // the four domains that each have their own *LibraryService with the same
  // ownership-check shape
  LibraryEpisodeNotAired: "library.episode_not_aired",
  LibraryCalendarUnavailable: "library.calendar_unavailable",
  LibraryEpisodeNotFound: "library.episode_not_found",
  LibrarySeasonEmpty: "library.season_empty",
  LibrarySeasonNotFound: "library.season_not_found",
  LibraryNoWatchToUndo: "library.no_watch_to_undo",
  LibraryWatchBatchTooLarge: "library.watch_batch_too_large",
  LibraryEntryNotFound: "library.entry_not_found",
  LibraryEntryForbidden: "library.entry_forbidden",
  LibraryRelistenNotListened: "library.relisten_not_listened",
  LibraryRewatchNotFinished: "library.rewatch_not_finished",
  LibraryDropFinished: "library.drop_finished",
  LibraryPauseRefused: "library.pause_refused",
  LibraryMovieNotReleased: "library.movie_not_released",
  LibraryAnimeNotAired: "library.anime_not_aired",
  LibraryGameNotReleased: "library.game_not_released",
  LibraryAlbumNotReleased: "library.album_not_released",
  // A platform the game isn't listed on (GameItem.platforms).
  LibraryGamePlatformInvalid: "library.game_platform_invalid",
  LibraryReplayNotFound: "library.replay_not_found",
  LibrarySessionNotFound: "library.session_not_found",
  LibrarySessionForbidden: "library.session_forbidden",
  LibrarySessionDateFuture: "library.session_date_future",
  LibrarySessionInvalidPages: "library.session_invalid_pages",
  LibrarySessionTimerAlreadyRunning: "library.session_timer_already_running",
  LibrarySessionTimerNotFound: "library.session_timer_not_found",
  LibraryBookEditionRequired: "library.book_edition_required",
  LibrarySavedViewNotFound: "library.saved_view_not_found",
  LibrarySavedViewFreeQuotaExceeded: "library.saved_view_free_quota_exceeded",
  LibrarySavedViewLimitReached: "library.saved_view_limit_reached",
  LibraryBulkInvalid: "library.bulk_invalid",

  // catalog — item/person/provider codes are shared across every catalogue
  // source (TMDB, IGDB, Open Library, MusicBrainz)
  CatalogUnknownMediaType: "catalog.unknown_media_type",
  CatalogNoPersonDetails: "catalog.no_person_details",
  CatalogMediaTypeRequired: "catalog.media_type_required",
  CatalogItemNotFound: "catalog.item_not_found",
  CatalogBarcodeNotFound: "catalog.barcode_not_found",
  CatalogPersonNotFound: "catalog.person_not_found",
  CatalogStudioNotFound: "catalog.studio_not_found",
  CatalogFranchiseNotFound: "catalog.franchise_not_found",
  CatalogProviderUnavailable: "catalog.provider_unavailable",
  CatalogSearchQueryRequired: "catalog.search_query_required",

  // users
  UserAvatarTooLarge: "user.avatar_too_large",
  UserAvatarInvalidType: "user.avatar_invalid_type",
  UserAdultContentDisabled: "user.adult_content_disabled",
  UserCsvExportUnavailable: "user.csv_export_unavailable",
  UserAccountNotFound: "user.account_not_found",
  UserNotFound: "user.not_found",
  UserDomainDisabled: "user.domain_disabled",
  UserAvatarNotFound: "user.avatar_not_found",
  UserPremiumRequired: "user.premium_required",
  UserBirthDateFuture: "user.birth_date_future",
  UserAdultContentRequiresBirthDate: "user.adult_content_requires_birth_date",
  UserEmailAlreadyCurrent: "user.email_already_current",
  UserEmailAlreadyExists: "user.email_already_exists",
  UserEmailNotVerified: "user.email_not_verified",
  UserEmailChangeCodeInvalid: "user.email_change_code_invalid",
  UserPasswordSameAsCurrent: "user.password_same_as_current",
  UserUsernameTaken: "user.username_taken",
  /** The link in the "deletion scheduled" email is unknown, used, or the account is gone. */
  UserDeletionCancelLinkInvalid: "user.deletion_cancel_link_invalid",
  UserDeletionNotScheduled: "user.deletion_not_scheduled",
  /** The answer is written once and never replaced. */
  UserAcquisitionSourceAlreadySet: "user.acquisition_source_already_set",
  /** The instance doesn't ask: only loomkeep.app does. */
  UserAcquisitionSourceDisabled: "user.acquisition_source_disabled",

  // import
  ImportSimklConnectionFailed: "import.simkl_connection_failed",
  ImportMalformedExport: "import.malformed_export",
  ImportJobNotFound: "import.job_not_found",
  ImportJobForbidden: "import.job_forbidden",
  ImportJobSourceMismatch: "import.job_source_mismatch",
  ImportJobNoAnalysis: "import.job_no_analysis",
  ImportJobAlreadyRunning: "import.job_already_running",
  ImportInterrupted: "import.interrupted",
  /** The server is shutting down for a restart: no new import starts until it is back. */
  ImportServerRestarting: "import.server_restarting",
  /** The export has more CSV cells than an import reads (`params.maxCells`). */
  ImportExportTooLarge: "import.export_too_large",
  /** The account has used its analyses for the day (`params.limit`). */
  ImportDailyLimitReached: "import.daily_limit_reached",
  ImportUnknownSource: "import.unknown_source",
  ImportSourceUnavailable: "import.source_unavailable",
  ImportSteamProfileNotFound: "import.steam_profile_not_found",
  ImportSteamLibraryPrivate: "import.steam_library_private",
  ImportListenBrainzUserNotFound: "import.listenbrainz_user_not_found",
  ImportArchiveEmpty: "import.archive_empty",
  ImportArchiveUnreadable: "import.archive_unreadable",
  ImportArchiveMissingFiles: "import.archive_missing_files",
  ImportArchiveMalformed: "import.archive_malformed",
  /** A CSV import lacks a required column (`params.column`). */
  ImportCsvMissingColumn: "import.csv_missing_column",
  /** A cell of a CSV import can't be read (`params.line`, `params.column`, `params.value`). */
  ImportCsvInvalidValue: "import.csv_invalid_value",
  /** A TMDB export whose name says neither watchlist nor favorites (`params.file`). */
  ImportTmdbUnknownFile: "import.tmdb_unknown_file",

  // gamification
  GamificationAchievementNotFound: "gamification.achievement_not_found",
  GamificationFeatureDisabled: "gamification.feature_disabled",
  GamificationXpBelowZero: "gamification.xp_below_zero",
  GamificationBadgeSecret: "gamification.badge_secret",
  GamificationBadgeLimitReached: "gamification.badge_limit_reached",

  // cross-cutting — owned by the infra rather than a single domain
  ValidationFailed: "validation.failed",
  InvalidParam: "validation.invalid_param",
  InternalError: "internal.error",
  // Two requests raced and the other one wrote first (a unique constraint,
  // Prisma P2002) — reloading shows the state it left.
  InternalConflict: "internal.conflict",
  // The row a write targeted was removed in the meantime (Prisma P2025).
  InternalRecordGone: "internal.record_gone",

  // client-side only — never emitted by the API, thrown by apps/web's
  // request() when the fetch itself fails (see apps/web/src/lib/api/core.ts)
  NetworkOffline: "network.offline",
  NetworkTimeout: "network.timeout",
  // client-side only: the person closed the identity confirmation a sensitive
  // action asked for (see apps/web/src/lib/auth/reauth.svelte.ts)
  AuthReauthCancelled: "auth.reauth_cancelled",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Derives the Paraglide message key for an error code, e.g.
 * "library.episode_not_aired" -> "apierr_library_episode_not_aired".
 * `apierr_` (not `error_`) because `error_*` is already used by the generic
 * error page (error_generic_body, common_error...).
 */
export function errorCodeToMessageKey(code: ErrorCode): string {
  return `apierr_${code.replace(/\./g, "_")}`;
}

/**
 * Stable shape of every non-2xx API response body, built by
 * AllExceptionsFilter (apps/api/src/common/all-exceptions.filter.ts).
 * `code` is null when the throwing site hasn't been migrated to
 * AppException yet — apps/web falls back to a message keyed by `statusCode`
 * in that case (see apps/web/src/lib/api/errors.ts).
 */
export interface ApiErrorBody {
  statusCode: number;
  code: ErrorCode | null;
  params?: Record<string, string | number>;
  details?: {
    field: string;
    constraint: string;
    params?: (string | number | boolean)[];
  }[];
  requestId?: string;
  /** Dev-facing English text: logs, Swagger, debugging. Never displayed to the user. */
  message: string;
}
