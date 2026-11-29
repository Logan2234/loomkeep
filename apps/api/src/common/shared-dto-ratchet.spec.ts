import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// A request or response shape is a Nest class in apps/api, and the web reads
// it from the OpenAPI document generated from that class (docs/adr/0013). The
// `…Dto` types still declared in packages/shared/src/contracts predate that decision: each migration PR
// deletes some and takes them off this list, which only shrinks.
const NOT_MIGRATED_YET: Record<string, string[]> = {
  "account-deletion.ts": [
    "AccountDeletionScheduleDto",
    "AccountDeletionSummaryDto",
    "AccountDeletionTransferredListDto",
    "CancelAccountDeletionRequestDto",
    "ScheduleAccountDeletionRequestDto",
  ],
  "activity.ts": [
    "ActivityActorDto",
    "ActivityEventDto",
    "ActivityFeedTokenDto",
  ],
  "api-key.ts": [
    "ApiKeyDto",
    "ApiKeyQuotaDto",
    "ApiV1MeDto",
    "CreateApiKeyDto",
    "CreatedApiKeyDto",
  ],
  "auth.ts": [
    "AccountSecurityEventDto",
    "AuthResultResponseDto",
    "AuthTokensDto",
    "ChangeEmailRequestDto",
    "ChangePasswordRequestDto",
    "ConfirmEmailChangeRequestDto",
    "ConfirmTotpRequestDto",
    "ConfirmTotpResponseDto",
    "ForgotPasswordRequestDto",
    "InvitationPreviewDto",
    "InvitationPreviewRequestDto",
    "LoginRequestDto",
    "LoginResponseDto",
    "MfaStatusDto",
    "MfaVerifyRequestDto",
    "PersonalInvitationDto",
    "ReauthRequestDto",
    "ReauthResultDto",
    "ReauthStatusDto",
    "RegenerateRecoveryCodesResponseDto",
    "RegisterRequestDto",
    "RemoveWebauthnCredentialResponseDto",
    "RenameWebauthnCredentialRequestDto",
    "RenameWebauthnCredentialResponseDto",
    "ResendMfaEmailCodeRequestDto",
    "ResetPasswordRequestDto",
    "SessionDto",
    "SetEmailMfaRequestDto",
    "SetEmailMfaResponseDto",
    "SetPasswordlessRequestDto",
    "TotpSetupDto",
    "VerifyEmailRequestDto",
    "WebauthnCredentialDto",
    "WebauthnLoginOptionsRequestDto",
    "WebauthnLoginOptionsResponseDto",
    "WebauthnLoginVerifyRequestDto",
    "WebauthnMfaOptionsRequestDto",
    "WebauthnMfaOptionsResponseDto",
    "WebauthnMfaVerifyRequestDto",
    "WebauthnRegistrationOptionsDto",
    "WebauthnRegistrationVerifyRequestDto",
    "WebauthnRegistrationVerifyResponseDto",
  ],
  "bulk-entries.ts": [
    "BulkEntriesResultDto",
    "BulkEntriesTargetDto",
    "BulkUpdateEntriesDto",
  ],
  "catalog.ts": ["WatchProviderDto"],
  "chat.ts": [
    "ChatUnreadDto",
    "ConversationDto",
    "ConversationWorkDto",
    "EditMessageRequestDto",
    "ForwardMessageRequestDto",
    "MarkWorkUnreadRequestDto",
    "MessageDto",
    "MessageListDto",
    "MessageListWorkDto",
    "MessagePickDto",
    "MessagePollDto",
    "MessagePollOptionDto",
    "MessageReviewDto",
    "MessageSagaDto",
    "MessageSagaRefDto",
    "MessageWhereDto",
    "MessageWorkDto",
    "MuteConversationRequestDto",
    "OpenConversationRequestDto",
    "PickReelWorkDto",
    "PickRequestDto",
    "PickResultDto",
    "PinConversationRequestDto",
    "ReactMessageRequestDto",
    "RecommendWorkRequestDto",
    "RecommendWorkResultDto",
    "SendMessageRequestDto",
    "SendPickRequestDto",
    "SendPollRequestDto",
    "VotePollRequestDto",
    "WorkThreadDto",
  ],
  "comment.ts": ["CommentReactionSummaryDto"],
  "config.ts": ["PublicConfigDto"],
  "creator.ts": [
    "CreatorGroupDto",
    "CreatorRefDto",
    "CreatorSeriesRefDto",
    "CreatorWorkDto",
    "PersonPageDto",
    "StudioPageDto",
  ],
  "home-layout.ts": [
    "HomeLayoutDto",
    "HomePhoneLayoutDto",
    "HomePhoneWidgetDto",
    "HomeQuickLinkDto",
    "HomeWidgetConfigDto",
    "HomeWidgetDto",
  ],
  "import.ts": [
    "ImportAvailabilityDto",
    "ImportHistoryRunDto",
    "ImportJobDto",
    "ImportLastRunDto",
    "ImportRunDto",
    "TvTimeImportFilesDto",
  ],
  "instance-settings.ts": [
    "InstanceDomainAccountsDto",
    "InstanceSettingsDto",
    "UpdateInstanceSettingsDto",
  ],
  "list.ts": ["ListMembershipDto"],
  "migration-export.ts": ["MigrationExportDto", "MigrationExportFileDto"],
  "newsletter.ts": ["NewsletterSendDto", "UnsubscribeNewsletterRequestDto"],
  "notification.ts": ["NotificationCountsDto", "NotificationDto"],
  "onboarding.ts": ["OnboardingChecklistDto", "OnboardingStepDto"],
  "push.ts": [
    "NativePushSubscriptionRequestDto",
    "PushDeviceCountDto",
    "PushPublicKeyDto",
    "PushSubscriptionRequestDto",
  ],
  "report.ts": [
    "ModerationReasonRequestDto",
    "ModerationTransparencyDto",
    "ReportContextMessageDto",
    "ReportDto",
    "ReportPendingCountDto",
    "ReportTargetOwnerDto",
    "ReportTargetSummaryDto",
  ],
  "review.ts": ["ReviewTargetSummaryDto"],
  "saga.ts": ["LibrarySagaDto", "LibrarySagasDto"],
  "saved-view.ts": [
    "CreateSavedViewDto",
    "SavedViewDto",
    "SavedViewFiltersDto",
    "UpdateSavedViewDto",
  ],
  "search.ts": ["WorkSearchHitDto", "WorkSearchResultDto"],
  "session.ts": [
    "FinishSessionTimerDto",
    "SessionTimerDto",
    "SessionWeekDayDto",
    "StartSessionTimerDto",
  ],
  "social.ts": ["UserSummaryDto"],
  "stats.ts": ["PossessionBreakdownDto", "RatingVsCommunityDto"],
  "user.ts": [
    "SetAcquisitionSourceRequestDto",
    "UpdateUserRequestDto",
    "UpdateUsernameRequestDto",
    "UploadAvatarRequestDto",
    "UserDto",
    "UsernameAvailabilityDto",
  ],
  "widget.ts": ["WidgetTokenDto"],
};

function declaredDtos(): Record<string, string[]> {
  const dir = join(__dirname, "../../../../packages/shared/src/contracts");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".spec.ts"))
      .map((file) => [
        file,
        [
          ...readFileSync(join(dir, file), "utf8").matchAll(
            /^export (?:interface|type) (\w+Dto)\b/gm,
          ),
        ]
          .map((match) => match[1])
          .sort(),
      ])
      .filter(([, names]) => names.length > 0),
  );
}

describe("shared contracts", () => {
  it("declare no request or response DTO beyond those not migrated yet", () => {
    expect(declaredDtos()).toEqual(NOT_MIGRATED_YET);
  });
});
