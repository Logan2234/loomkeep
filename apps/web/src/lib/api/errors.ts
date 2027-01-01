import { m } from "#lib/paraglide/messages.js";
import { formatNumber, formatRetryDelay } from "#lib/ui/format.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { LIST_LIMITS, SAVED_VIEW_LIMITS } from "@loomkeep/shared/contracts";
import { ApiError } from "./core";

/**
 * One message per ErrorCode. `satisfies Record<ErrorCode, ...>` is
 * load-bearing: adding a code in packages/shared without adding a message
 * here breaks the typecheck (pnpm --filter @loomkeep/web check, already run
 * by the pre-push hook) — don't weaken it to Record<string, ...> or
 * Partial<...>.
 */
const MESSAGES = {
  [ErrorCode.AuthMfaRequired]: () => m.apierr_auth_mfa_required(),
  [ErrorCode.AuthAccountNotFound]: () => m.apierr_auth_account_not_found(),
  [ErrorCode.AuthEmailAlreadyExists]: () =>
    m.apierr_auth_email_already_exists(),
  [ErrorCode.AuthRegistrationDisabled]: () =>
    m.apierr_auth_registration_disabled(),
  [ErrorCode.AuthTermsRequired]: () => m.apierr_auth_terms_required(),
  [ErrorCode.AuthAntiBotVerificationFailed]: () =>
    m.apierr_auth_anti_bot_verification_failed(),
  [ErrorCode.AuthPasswordBreached]: () => m.apierr_auth_password_breached(),
  [ErrorCode.AuthInvalidVerificationToken]: () =>
    m.apierr_auth_invalid_verification_token(),
  [ErrorCode.AuthAlreadyVerified]: () => m.apierr_auth_already_verified(),
  [ErrorCode.AuthInvalidCredentials]: () => m.apierr_auth_invalid_credentials(),
  [ErrorCode.AuthAccountSuspended]: () => m.apierr_auth_account_suspended(),
  [ErrorCode.AuthInvalidMfaChallenge]: () =>
    m.apierr_auth_invalid_mfa_challenge(),
  [ErrorCode.AuthMfaTooManyAttempts]: () =>
    m.apierr_auth_mfa_too_many_attempts(),
  [ErrorCode.AuthMfaAccountLocked]: () => m.apierr_auth_mfa_account_locked(),
  [ErrorCode.AuthLoginSlowedDown]: (err) =>
    m.apierr_auth_login_slowed_down({
      delay: formatRetryDelay(Number(err.params?.retryAfterSeconds ?? 1)),
    }),
  [ErrorCode.AuthMfaInvalidCode]: () => m.apierr_auth_mfa_invalid_code(),
  [ErrorCode.AuthInvalidRefreshToken]: () =>
    m.apierr_auth_invalid_refresh_token(),
  [ErrorCode.AuthRefreshSuperseded]: () => m.apierr_auth_refresh_superseded(),
  [ErrorCode.AuthInvalidResetToken]: () => m.apierr_auth_invalid_reset_token(),
  [ErrorCode.AuthMfaTotpAlreadyEnabled]: () =>
    m.apierr_auth_mfa_totp_already_enabled(),
  [ErrorCode.AuthMfaTotpNotInProgress]: () =>
    m.apierr_auth_mfa_totp_not_in_progress(),
  [ErrorCode.AuthCurrentPasswordIncorrect]: () =>
    m.apierr_auth_current_password_incorrect(),
  [ErrorCode.AuthReauthRequired]: () => m.apierr_auth_reauth_required(),
  [ErrorCode.AuthReauthTooManyAttempts]: () =>
    m.apierr_auth_reauth_too_many_attempts(),
  [ErrorCode.AuthTotpCodeReused]: () => m.apierr_auth_totp_code_reused(),
  [ErrorCode.AuthMissingAccessToken]: () =>
    m.apierr_auth_missing_access_token(),
  [ErrorCode.AuthInvalidAccessToken]: () =>
    m.apierr_auth_invalid_access_token(),
  [ErrorCode.AuthMissingExceptParam]: () =>
    m.apierr_auth_missing_except_param(),
  [ErrorCode.AuthWebauthnChallengeExpired]: () =>
    m.apierr_auth_webauthn_challenge_expired(),
  [ErrorCode.AuthWebauthnVerificationFailed]: () =>
    m.apierr_auth_webauthn_verification_failed(),
  [ErrorCode.AuthWebauthnCredentialNotFound]: () =>
    m.apierr_auth_webauthn_credential_not_found(),
  [ErrorCode.AuthPasswordlessRequiresCredential]: () =>
    m.apierr_auth_passwordless_requires_credential(),
  [ErrorCode.AuthInvalidInvitation]: () => m.apierr_auth_invalid_invitation(),
  [ErrorCode.AuthInvitationExpired]: () => m.apierr_auth_invitation_expired(),
  [ErrorCode.AuthInvitationEmailMismatch]: () =>
    m.apierr_auth_invitation_email_mismatch(),
  [ErrorCode.AuthInvalidApiKey]: () => m.apierr_auth_invalid_api_key(),
  [ErrorCode.AuthApiKeyForbidden]: () => m.apierr_auth_api_key_forbidden(),
  [ErrorCode.AuthOriginRefused]: () => m.apierr_auth_origin_refused(),
  [ErrorCode.ApiKeyNotFound]: () => m.apierr_api_key_not_found(),
  [ErrorCode.ApiKeyLimitReached]: () => m.apierr_api_key_limit_reached(),
  [ErrorCode.ApiKeyExpiryInPast]: () => m.apierr_api_key_expiry_in_past(),
  [ErrorCode.ApiRateLimited]: () => m.apierr_api_rate_limited(),
  [ErrorCode.ApiDisabled]: () => m.apierr_api_disabled(),
  [ErrorCode.SecretScanningUnauthorized]: () =>
    m.apierr_api_secret_scanning_unauthorized(),
  [ErrorCode.AdminCacheItemNotFound]: () =>
    m.apierr_admin_cache_item_not_found(),
  [ErrorCode.AdminCacheResyncFailed]: () =>
    m.apierr_admin_cache_resync_failed(),
  [ErrorCode.EeUnlicensed]: () => m.apierr_ee_unlicensed(),
  [ErrorCode.LibraryEpisodeNotAired]: () =>
    m.apierr_library_episode_not_aired(),
  [ErrorCode.LibraryMovieNotReleased]: () =>
    m.apierr_library_movie_not_released(),
  [ErrorCode.LibraryAnimeNotAired]: () => m.apierr_library_anime_not_aired(),
  [ErrorCode.LibraryGamePlatformInvalid]: () =>
    m.apierr_library_game_platform_invalid(),
  [ErrorCode.LibraryGameNotReleased]: () =>
    m.apierr_library_game_not_released(),
  [ErrorCode.LibraryAlbumNotReleased]: () =>
    m.apierr_library_album_not_released(),
  [ErrorCode.LibraryCalendarUnavailable]: () =>
    m.apierr_library_calendar_unavailable(),
  [ErrorCode.LibraryEpisodeNotFound]: () =>
    m.apierr_library_episode_not_found(),
  [ErrorCode.LibrarySeasonEmpty]: () => m.apierr_library_season_empty(),
  [ErrorCode.LibraryRewatchNotFinished]: () =>
    m.apierr_library_rewatch_not_finished(),
  [ErrorCode.LibraryDropFinished]: () => m.apierr_library_drop_finished(),
  [ErrorCode.LibraryPauseRefused]: () => m.apierr_library_pause_refused(),
  [ErrorCode.LibrarySeasonNotFound]: () => m.apierr_library_season_not_found(),
  [ErrorCode.LibraryNoWatchToUndo]: () => m.apierr_library_no_watch_to_undo(),
  [ErrorCode.LibraryWatchBatchTooLarge]: () =>
    m.apierr_library_watch_batch_too_large(),
  [ErrorCode.LibraryEntryNotFound]: () => m.apierr_library_entry_not_found(),
  [ErrorCode.LibraryEntryForbidden]: () => m.apierr_library_entry_forbidden(),
  [ErrorCode.LibrarySessionNotFound]: () =>
    m.apierr_library_session_not_found(),
  [ErrorCode.LibrarySessionForbidden]: () =>
    m.apierr_library_session_forbidden(),
  [ErrorCode.LibrarySessionDateFuture]: () =>
    m.apierr_library_session_date_future(),
  [ErrorCode.LibrarySessionInvalidPages]: () =>
    m.apierr_library_session_invalid_pages(),
  [ErrorCode.LibraryBookEditionRequired]: () =>
    m.apierr_library_book_edition_required(),
  [ErrorCode.LibraryRelistenNotListened]: () =>
    m.apierr_library_relisten_not_listened(),
  [ErrorCode.LibraryReplayNotFound]: () => m.apierr_library_replay_not_found(),
  [ErrorCode.LibrarySavedViewNotFound]: () =>
    m.apierr_library_saved_view_not_found(),
  [ErrorCode.LibraryBulkInvalid]: () => m.apierr_library_bulk_invalid(),
  [ErrorCode.LibrarySavedViewFreeQuotaExceeded]: () =>
    m.apierr_library_saved_view_free_quota_exceeded({
      free: SAVED_VIEW_LIMITS.free,
    }),
  [ErrorCode.LibrarySavedViewLimitReached]: () =>
    m.apierr_library_saved_view_limit_reached({ max: SAVED_VIEW_LIMITS.max }),
  [ErrorCode.CatalogUnknownMediaType]: () =>
    m.apierr_catalog_unknown_media_type(),
  [ErrorCode.CatalogNoPersonDetails]: () =>
    m.apierr_catalog_no_person_details(),
  [ErrorCode.CatalogMediaTypeRequired]: () =>
    m.apierr_catalog_media_type_required(),
  [ErrorCode.CatalogItemNotFound]: () => m.apierr_catalog_item_not_found(),
  [ErrorCode.CatalogBarcodeNotFound]: () =>
    m.apierr_catalog_barcode_not_found(),
  [ErrorCode.CatalogPersonNotFound]: () => m.apierr_catalog_person_not_found(),
  [ErrorCode.CatalogStudioNotFound]: () => m.apierr_catalog_studio_not_found(),
  [ErrorCode.CatalogFranchiseNotFound]: () =>
    m.apierr_catalog_franchise_not_found(),
  [ErrorCode.CatalogProviderUnavailable]: () =>
    m.apierr_catalog_provider_unavailable(),
  [ErrorCode.CatalogSearchQueryRequired]: () =>
    m.apierr_catalog_search_query_required(),
  [ErrorCode.AdminCacheItemReferenced]: () =>
    m.apierr_admin_cache_item_referenced(),
  [ErrorCode.AdminCacheItemHasContent]: () =>
    m.apierr_admin_cache_item_has_content(),
  [ErrorCode.AdminEmailTemplateNotFound]: () =>
    m.apierr_admin_email_template_not_found(),
  [ErrorCode.AdminSmtpNotConfigured]: () =>
    m.apierr_admin_smtp_not_configured(),
  [ErrorCode.AdminUnknownJob]: () => m.apierr_admin_unknown_job(),
  [ErrorCode.AdminJobAlreadyRunning]: () =>
    m.apierr_admin_job_already_running(),
  [ErrorCode.AdminAccountNotFound]: () => m.apierr_admin_account_not_found(),
  [ErrorCode.AdminSettingLockedByEnv]: () =>
    m.apierr_admin_setting_locked_by_env(),
  [ErrorCode.AdminNoDomainLeft]: () => m.apierr_admin_no_domain_left(),
  [ErrorCode.AdminResetLinkMailConfigured]: () =>
    m.apierr_admin_reset_link_mail_configured(),
  [ErrorCode.AdminReportNotFound]: () => m.apierr_admin_report_not_found(),
  [ErrorCode.AdminCannotSelfDemote]: () => m.apierr_admin_cannot_self_demote(),
  [ErrorCode.AdminCannotSelfDelete]: () => m.apierr_admin_cannot_self_delete(),
  [ErrorCode.AdminForbidden]: () => m.apierr_admin_forbidden(),
  [ErrorCode.AdminBackupNotFound]: () => m.apierr_admin_backup_not_found(),
  [ErrorCode.AdminBackupNotOrphan]: () => m.apierr_admin_backup_not_orphan(),
  [ErrorCode.AdminBackupIncomplete]: () => m.apierr_admin_backup_incomplete(),
  [ErrorCode.AdminMisconfigured]: () => m.apierr_admin_misconfigured(),
  [ErrorCode.AdminUnauthorized]: () => m.apierr_admin_unauthorized(),
  [ErrorCode.AdminInstancePingsNotReceived]: () =>
    m.apierr_admin_instance_pings_not_received(),
  [ErrorCode.AdminSurveyUnavailable]: () => m.apierr_admin_survey_unavailable(),
  [ErrorCode.AdminSurveyAlreadyAnswered]: () =>
    m.apierr_admin_survey_already_answered(),
  [ErrorCode.AdminSurveyNotSent]: () => m.apierr_admin_survey_not_sent(),
  [ErrorCode.AdminSurveysNotReceived]: () =>
    m.apierr_admin_surveys_not_received(),
  [ErrorCode.AdminAnnouncementInvalid]: () =>
    m.apierr_admin_announcement_invalid(),
  [ErrorCode.AdminInvitationNotFound]: () =>
    m.apierr_admin_invitation_not_found(),
  [ErrorCode.AdminInvitationEmailRegistered]: () =>
    m.apierr_admin_invitation_email_registered(),
  [ErrorCode.AdminInvitationAlreadyPending]: () =>
    m.apierr_admin_invitation_already_pending(),
  [ErrorCode.AdminInvitationNotRenewable]: () =>
    m.apierr_admin_invitation_not_renewable(),
  [ErrorCode.CommentUnknownTargetType]: () =>
    m.apierr_comment_unknown_target_type(),
  [ErrorCode.CommentParentNotFound]: () => m.apierr_comment_parent_not_found(),
  [ErrorCode.CommentNotFound]: () => m.apierr_comment_not_found(),
  [ErrorCode.CommentForbidden]: () => m.apierr_comment_forbidden(),
  [ErrorCode.CommentParticipationRequiresLibrary]: () =>
    m.apierr_comment_participation_requires_library(),
  [ErrorCode.CommentInteractionBlocked]: () =>
    m.apierr_comment_interaction_blocked(),
  [ErrorCode.ChatFeatureDisabled]: () => m.apierr_chat_feature_disabled(),
  [ErrorCode.ChatNotFriends]: () => m.apierr_chat_not_friends(),
  [ErrorCode.ChatConversationNotFound]: () =>
    m.apierr_chat_conversation_not_found(),
  [ErrorCode.ChatMessageNotFound]: () => m.apierr_chat_message_not_found(),
  [ErrorCode.ChatForbidden]: () => m.apierr_chat_forbidden(),
  [ErrorCode.ChatReadOnly]: () => m.apierr_chat_read_only(),
  [ErrorCode.ChatWorkNotFound]: () => m.apierr_chat_work_not_found(),
  [ErrorCode.ChatReviewNotFound]: () => m.apierr_chat_review_not_found(),
  [ErrorCode.ChatListNotShareable]: () => m.apierr_chat_list_not_shareable(),
  [ErrorCode.ChatPollOptionNotFound]: () =>
    m.apierr_chat_poll_option_not_found(),
  [ErrorCode.ChatSagaNotFound]: () => m.apierr_chat_saga_not_found(),
  [ErrorCode.ChatPickNotInPile]: () => m.apierr_chat_pick_not_in_pile(),
  [ErrorCode.ChatWhereNotVideo]: () => m.apierr_chat_where_not_video(),
  [ErrorCode.ChatPinLimit]: () => m.apierr_chat_pin_limit(),
  [ErrorCode.ChatForwardToOrigin]: () => m.apierr_chat_forward_to_origin(),
  [ErrorCode.ListInvalidMembershipTarget]: () =>
    m.apierr_lists_invalid_membership_target(),
  [ErrorCode.ListNotFound]: () => m.apierr_lists_not_found(),
  [ErrorCode.ListOwnerOnlyVisibility]: () =>
    m.apierr_lists_owner_only_visibility(),
  [ErrorCode.ListForbidden]: () => m.apierr_lists_forbidden(),
  [ErrorCode.ListItemNotFound]: () => m.apierr_lists_item_not_found(),
  [ErrorCode.ListItemAlreadyExists]: () => m.apierr_lists_item_already_exists(),
  [ErrorCode.ListItemLimitReached]: () =>
    m.apierr_lists_item_limit_reached({ max: LIST_LIMITS.items }),
  [ErrorCode.ListWorkNotFound]: () => m.apierr_lists_work_not_found(),
  [ErrorCode.ListReorderMismatch]: () => m.apierr_lists_reorder_mismatch(),
  [ErrorCode.ListStale]: () => m.apierr_lists_stale(),
  [ErrorCode.ListCannotAddSelf]: () => m.apierr_lists_cannot_add_self(),
  [ErrorCode.ListMemberAlreadyEditor]: () =>
    m.apierr_lists_member_already_editor(),
  [ErrorCode.ListMemberNotFriend]: () => m.apierr_lists_member_not_friend(),
  [ErrorCode.ListMembershipNotFound]: () =>
    m.apierr_lists_membership_not_found(),
  [ErrorCode.MailSendFailed]: () => m.apierr_mail_send_failed(),
  [ErrorCode.NewsletterWebhookInvalidPayload]: () =>
    m.apierr_newsletter_webhook_invalid_payload(),
  [ErrorCode.NewsletterInvalidUnsubscribeLink]: () =>
    m.apierr_newsletter_invalid_unsubscribe_link(),
  [ErrorCode.NewsletterSendNotFound]: () =>
    m.apierr_newsletter_send_not_found(),
  [ErrorCode.NewsletterWebhookUnauthorized]: () =>
    m.apierr_newsletter_webhook_unauthorized(),
  [ErrorCode.NotificationNotFound]: () => m.apierr_notifications_not_found(),
  [ErrorCode.NotificationPushEndpointTaken]: () =>
    m.apierr_notifications_push_endpoint_taken(),
  [ErrorCode.NotificationActionInvalid]: () =>
    m.apierr_notifications_action_invalid(),
  [ErrorCode.HomeScreenWidgetTokenInvalid]: () =>
    m.apierr_home_screen_widgets_token_invalid(),
  [ErrorCode.ReportReasonRequired]: () => m.apierr_reports_reason_required(),
  [ErrorCode.ReportInvalidMotif]: () => m.apierr_reports_invalid_motif(),
  [ErrorCode.ReportNotFound]: () => m.apierr_reports_not_found(),
  [ErrorCode.ReportAlreadyFiled]: () => m.apierr_reports_already_filed(),
  [ErrorCode.ReportCannotReportOwnContent]: () =>
    m.apierr_reports_cannot_report_own_content(),
  [ErrorCode.ReviewUnknownTargetType]: () =>
    m.apierr_reviews_unknown_target_type(),
  [ErrorCode.UserExportTooSoon]: () => m.apierr_users_export_too_soon(),
  [ErrorCode.ReviewTargetNotFound]: () => m.apierr_reviews_target_not_found(),
  [ErrorCode.ReviewNotFound]: () => m.apierr_reviews_not_found(),
  [ErrorCode.ReviewCannotVoteSelf]: () => m.apierr_reviews_cannot_vote_self(),
  [ErrorCode.SocialCannotFollowSelf]: () =>
    m.apierr_social_cannot_follow_self(),
  [ErrorCode.SocialGhostPublicOnly]: () => m.apierr_social_ghost_public_only(),
  [ErrorCode.SocialUnblockFirst]: () => m.apierr_social_unblock_first(),
  [ErrorCode.SocialFollowRequestNotFound]: () =>
    m.apierr_social_follow_request_not_found(),
  [ErrorCode.SocialCannotBlockSelf]: () => m.apierr_social_cannot_block_self(),
  [ErrorCode.SocialFeatureDisabled]: () => m.apierr_social_feature_disabled(),
  [ErrorCode.SocialActivityFeedUnavailable]: () =>
    m.apierr_social_activity_feed_unavailable(),
  [ErrorCode.SocialActivityNotFound]: () =>
    m.apierr_social_activity_not_found(),
  [ErrorCode.SocialCannotReactSelf]: () => m.apierr_social_cannot_react_self(),
  [ErrorCode.StatsRatingOrDecadeOnly]: () =>
    m.apierr_stats_rating_or_decade_only(),
  [ErrorCode.StatsInvalidRating]: () => m.apierr_stats_invalid_rating(),
  [ErrorCode.StatsInvalidDecade]: () => m.apierr_stats_invalid_decade(),
  [ErrorCode.StatsRatingOrDecadeRequired]: () =>
    m.apierr_stats_rating_or_decade_required(),
  [ErrorCode.UserAdultContentDisabled]: () =>
    m.apierr_user_adult_content_disabled(),
  [ErrorCode.UserCsvExportUnavailable]: () =>
    m.apierr_user_csv_export_unavailable(),
  [ErrorCode.UserAccountNotFound]: () => m.apierr_user_account_not_found(),
  [ErrorCode.UserNotFound]: () => m.apierr_user_not_found(),
  [ErrorCode.UserDomainDisabled]: () => m.apierr_user_domain_disabled(),
  [ErrorCode.UserAvatarNotFound]: () => m.apierr_user_avatar_not_found(),
  [ErrorCode.UserPremiumRequired]: () => m.apierr_user_premium_required(),
  [ErrorCode.UserBirthDateFuture]: () => m.apierr_user_birth_date_future(),
  [ErrorCode.UserAdultContentRequiresBirthDate]: () =>
    m.apierr_user_adult_content_requires_birth_date(),
  [ErrorCode.UserEmailNotVerified]: () => m.apierr_user_email_not_verified(),
  [ErrorCode.UserEmailAlreadyCurrent]: () =>
    m.apierr_user_email_already_current(),
  [ErrorCode.UserEmailAlreadyExists]: () =>
    m.apierr_user_email_already_exists(),
  [ErrorCode.UserEmailChangeCodeInvalid]: () =>
    m.apierr_user_email_change_code_invalid(),
  [ErrorCode.UserPasswordSameAsCurrent]: () =>
    m.apierr_user_password_same_as_current(),
  [ErrorCode.UserUsernameTaken]: () => m.apierr_user_username_taken(),
  [ErrorCode.UserDeletionCancelLinkInvalid]: () =>
    m.apierr_user_deletion_cancel_link_invalid(),
  [ErrorCode.UserDeletionNotScheduled]: () =>
    m.apierr_user_deletion_not_scheduled(),
  [ErrorCode.UserAcquisitionSourceAlreadySet]: () =>
    m.apierr_user_acquisition_source_already_set(),
  [ErrorCode.UserAcquisitionSourceDisabled]: () =>
    m.apierr_user_acquisition_source_disabled(),
  [ErrorCode.UserAvatarTooLarge]: () => m.apierr_user_avatar_too_large(),
  [ErrorCode.UserAvatarInvalidType]: () => m.apierr_user_avatar_invalid_type(),
  [ErrorCode.ImportSimklConnectionFailed]: () =>
    m.apierr_import_simkl_connection_failed(),
  [ErrorCode.ImportMalformedExport]: () => m.apierr_import_malformed_export(),
  [ErrorCode.ImportJobNotFound]: () => m.apierr_import_job_not_found(),
  [ErrorCode.ImportInterrupted]: () => m.apierr_import_interrupted(),
  [ErrorCode.ImportServerRestarting]: () => m.apierr_import_server_restarting(),
  [ErrorCode.ImportExportTooLarge]: (err) =>
    m.apierr_import_export_too_large({
      maxCells: formatNumber(Number(err.params?.maxCells ?? 0)),
    }),
  [ErrorCode.ImportDailyLimitReached]: (err) =>
    m.apierr_import_daily_limit_reached({
      limit: String(err.params?.limit ?? ""),
    }),
  [ErrorCode.ImportJobForbidden]: () => m.apierr_import_job_forbidden(),
  [ErrorCode.ImportJobSourceMismatch]: () =>
    m.apierr_import_job_source_mismatch(),
  [ErrorCode.ImportJobNoAnalysis]: () => m.apierr_import_job_no_analysis(),
  [ErrorCode.ImportJobAlreadyRunning]: () =>
    m.apierr_import_job_already_running(),
  [ErrorCode.ImportUnknownSource]: () => m.apierr_import_unknown_source(),
  [ErrorCode.ImportSourceUnavailable]: () =>
    m.apierr_import_source_unavailable(),
  [ErrorCode.ImportSteamProfileNotFound]: () =>
    m.apierr_import_steam_profile_not_found(),
  [ErrorCode.ImportSteamLibraryPrivate]: () =>
    m.apierr_import_steam_library_private(),
  [ErrorCode.ImportListenBrainzUserNotFound]: () =>
    m.apierr_import_listenbrainz_user_not_found(),
  [ErrorCode.ImportArchiveEmpty]: () => m.apierr_import_archive_empty(),
  [ErrorCode.ImportArchiveUnreadable]: () =>
    m.apierr_import_archive_unreadable(),
  [ErrorCode.ImportArchiveMissingFiles]: () =>
    m.apierr_import_archive_missing_files(),
  [ErrorCode.ImportArchiveMalformed]: () => m.apierr_import_archive_malformed(),
  [ErrorCode.ImportCsvMissingColumn]: (err) =>
    m.apierr_import_csv_missing_column({
      column: String(err.params?.column ?? ""),
    }),
  [ErrorCode.ImportCsvInvalidValue]: (err) =>
    m.apierr_import_csv_invalid_value({
      line: String(err.params?.line ?? ""),
      column: String(err.params?.column ?? ""),
      value: String(err.params?.value ?? ""),
    }),
  [ErrorCode.ImportTmdbUnknownFile]: (err) =>
    m.apierr_import_tmdb_unknown_file({ file: String(err.params?.file ?? "") }),
  [ErrorCode.LibrarySessionTimerAlreadyRunning]: () =>
    m.apierr_library_session_timer_already_running(),
  [ErrorCode.LibrarySessionTimerNotFound]: () =>
    m.apierr_library_session_timer_not_found(),
  [ErrorCode.InvalidParam]: () => m.apierr_validation_invalid_param(),
  [ErrorCode.ValidationFailed]: () => m.apierr_validation_failed(),
  [ErrorCode.InternalError]: () => m.apierr_internal_error(),
  [ErrorCode.InternalConflict]: () => m.apierr_internal_conflict(),
  [ErrorCode.InternalRecordGone]: () => m.apierr_internal_record_gone(),
  [ErrorCode.NetworkOffline]: () => m.apierr_network_offline(),
  [ErrorCode.NetworkTimeout]: () => m.apierr_network_timeout(),
  [ErrorCode.AuthReauthCancelled]: () => m.apierr_auth_reauth_cancelled(),
  [ErrorCode.GamificationAchievementNotFound]: () =>
    m.apierr_gamification_achievement_not_found(),
  [ErrorCode.GamificationXpBelowZero]: () =>
    m.apierr_gamification_xp_below_zero(),
  [ErrorCode.GamificationFeatureDisabled]: () =>
    m.apierr_gamification_feature_disabled(),
  [ErrorCode.GamificationBadgeSecret]: () =>
    m.apierr_gamification_badge_secret(),
  [ErrorCode.GamificationBadgeLimitReached]: () =>
    m.apierr_gamification_badge_limit_reached(),
  [ErrorCode.ContactUnavailable]: () => m.apierr_contact_unavailable(),
  [ErrorCode.ContactSendFailed]: () => m.apierr_contact_send_failed(),
} satisfies Record<ErrorCode, (err: ApiError) => string>;

/**
 * Generic message per HTTP status, used when `code` is absent or unknown to
 * this build, such as when a cached PWA talks to a newer API.
 */
const STATUS_MESSAGES: Record<number, () => string> = {
  400: () => m.apierr_status_400(),
  401: () => m.apierr_status_401(),
  403: () => m.apierr_status_403(),
  404: () => m.apierr_status_404(),
  409: () => m.apierr_status_409(),
  429: () => m.apierr_status_429(),
};

function statusFallback(err: ApiError): string {
  // 429 is the one status fallback with something dynamic to say: the
  // Retry-After header, parsed in core.ts's request(). Every other status
  // fallback is a static sentence.
  if (err.status === 429 && err.retryAfterSeconds !== undefined) {
    return m.apierr_status_429_retry({
      delay: formatRetryDelay(err.retryAfterSeconds),
    });
  }

  if (err.status in STATUS_MESSAGES) return STATUS_MESSAGES[err.status]();
  if (err.status >= 500 || err.status === 0) return m.apierr_status_500();
  return m.apierr_status_400();
}

/**
 * Translates an error from an API call into a user-facing string. Always
 * use this instead of reading `err.message` directly — that's the API's
 * dev-facing English text (see ApiError's doc comment), never meant for
 * display. `request()` wraps every failure, including rejected fetches, into
 * an ApiError. A non-ApiError therefore indicates a caller bug and receives
 * the generic fallback.
 */
export function resolveApiError(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return m.apierr_status_500();
  }

  if (err.code && err.code in MESSAGES) {
    return MESSAGES[err.code](err);
  }

  return statusFallback(err);
}
