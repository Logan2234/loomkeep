import { Prisma } from "@prisma/client";

/**
 * Every relation to `User` in the schema, and what the export does with it.
 * The export promises "everything": a new table tied to an account fails
 * here until it is exported (data-export.service.ts or a domain adapter) or
 * listed as left out, with the reason (audit 2026-11-17, LEG-03).
 */
const EXPORTED = new Set([
  "ActivityEvent.user",
  "ActivityReaction.user",
  "ApiKey.user",
  "Block.blocker",
  "BookEntry.user",
  "Comment.author",
  "CommentMention.user",
  "CommentReaction.user",
  "CommentThreadRead.user",
  "ConversationMember.user",
  "EmailChangeRequest.user",
  "EpisodeWatch.user",
  "Follow.followee",
  "Follow.follower",
  "GameEntry.user",
  "ImportRun.user",
  "Invitation.redeemedBy",
  "List.user",
  "ListItem.addedBy",
  "ListMember.user",
  "ListNotificationMute.user",
  "MediaEntry.user",
  "Message.author",
  "MessagePollVote.user",
  "MessageReaction.user",
  "ModerationDecision.subject",
  "MusicEntry.user",
  "Notification.user",
  "PodcastEntry.user",
  "PodcastListen.user",
  "PushSubscription.user",
  "ReadingGoal.user",
  "RefreshToken.user",
  "Report.reporter",
  "Report.targetOwner",
  "Review.user",
  "ReviewVote.user",
  "SavedView.user",
  "StarterLot.user",
  "StarterSkip.user",
  "SecurityEvent.user",
  "SessionTimer.user",
  "Subscription.user",
  "UserAchievement.user",
  "UserAvatar.user",
  "UserConsent.user",
  "UserDevice.user",
  "UserEntitlement.user",
  "UserMfa.user",
  "UserOnboarding.user",
  "UserPreferences.user",
  "UserScore.user",
  "UserSubscriptionPrice.user",
  "VisibilitySetting.user",
  "WebauthnCredential.user",
  "XpEntry.user",
]);

const LEFT_OUT: Record<string, string> = {
  "Block.blocked": "who blocked the account is theirs to keep",
  "ImportAnalysisCounter.user":
    "a daily count of import analyses, a rate limit rather than the member's data",
  "Invitation.createdBy": "invitations an administrator sent, not their data",
  "MfaLoginChallenge.user": "a sign-in in progress, gone within minutes",
  "MfaRecoveryCode.user": "credentials, never handed over",
  "Notification.actor":
    "other members' notifications about the account, theirs and erased with it",
  "ModerationDecision.decidedBy":
    "decisions taken as a moderator, about others",
  "Report.resolvedBy": "reports handled as a moderator, about others",
  "UserToken.user": "single-use links, credentials",
  "UserUrlToken.user": "feed tokens, credentials",
  "WebauthnChallenge.user":
    "a passkey ceremony in progress, gone within minutes",
};

const userRelations = Prisma.dmmf.datamodel.models.flatMap((model) =>
  model.fields
    .filter((field) => field.type === "User")
    .map((field) => `${model.name}.${field.name}`),
);

describe("Data export coverage", () => {
  it("exports or explains every relation to an account", () => {
    const unclassified = userRelations.filter(
      (relation) => !EXPORTED.has(relation) && !(relation in LEFT_OUT),
    );
    expect(unclassified).toEqual([]);
  });

  it("lists no relation the schema doesn't have", () => {
    const known = new Set(userRelations);
    const stale = [...EXPORTED, ...Object.keys(LEFT_OUT)].filter(
      (relation) => !known.has(relation),
    );
    expect(stale).toEqual([]);
  });
});
