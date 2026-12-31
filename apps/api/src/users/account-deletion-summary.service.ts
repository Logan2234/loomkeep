import { Injectable } from "@nestjs/common";
import { allOf } from "../common/async.util";
import { PrismaService } from "../prisma/prisma.service";
import type { AccountDeletionSummaryResponseDto } from "./dto/account-deletion-summary-response.dto";

@Injectable()
export class AccountDeletionSummaryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Live preview of what deleting the account would do, for the confirmation
   * modal — every category is always present, even at 0 rows, so the summary
   * reads as exhaustive. Mirrors the `onDelete` behaviour in the Prisma schema and
   * AccountDeletionService: owned rows cascade away; what other members can
   * see (reviews, comments, items added to their lists) is detached
   * (SetNull) instead; lists with editors change hands.
   */
  async deletionSummary(
    userId: string,
  ): Promise<AccountDeletionSummaryResponseDto> {
    const own = { userId };
    const rows = await allOf({
      sessions: this.prisma.refreshToken.count({ where: own }),
      user: this.prisma.userMfa.findUnique({
        where: { userId },
        select: { totpEnabled: true, emailEnabled: true },
      }),
      library: this.prisma.mediaEntry.count({ where: own }),
      episodeWatches: this.prisma.episodeWatch.count({ where: own }),
      movieRewatches: this.prisma.movieReplay.count({
        where: { mediaEntry: own },
      }),
      seriesRewatches: this.prisma.seriesRewatch.count({
        where: { mediaEntry: own },
      }),
      games: this.prisma.gameEntry.count({ where: own }),
      gamePlaythroughs: this.prisma.gamePlaythrough.count({
        where: { gameEntry: own },
      }),
      gameSessions: this.prisma.gameSession.count({
        where: { gameEntry: own },
      }),
      books: this.prisma.bookEntry.count({ where: own }),
      bookReadings: this.prisma.bookReading.count({
        where: { bookEntry: own },
      }),
      bookSessions: this.prisma.bookSession.count({
        where: { bookEntry: own },
      }),
      readingGoals: this.prisma.readingGoal.count({ where: own }),
      sessionTimers: this.prisma.sessionTimer.count({ where: own }),
      music: this.prisma.musicEntry.count({ where: own }),
      musicRelistens: this.prisma.musicRelisten.count({
        where: { musicEntry: own },
      }),
      podcasts: this.prisma.podcastEntry.count({ where: own }),
      podcastListens: this.prisma.podcastListen.count({ where: own }),
      soloLists: this.prisma.list.count({
        where: { userId, members: { none: {} } },
      }),
      listMemberships: this.prisma.listMember.count({ where: own }),
      listMutes: this.prisma.listNotificationMute.count({ where: own }),
      follows: this.prisma.follow.count({
        where: { OR: [{ followerId: userId }, { followeeId: userId }] },
      }),
      blocks: this.prisma.block.count({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      }),
      reviewVotes: this.prisma.reviewVote.count({ where: own }),
      commentReactions: this.prisma.commentReaction.count({ where: own }),
      activityReactions: this.prisma.activityReaction.count({ where: own }),
      notifications: this.prisma.notification.count({ where: own }),
      activity: this.prisma.activityEvent.count({ where: own }),
      achievements: this.prisma.userAchievement.count({ where: own }),
      savedViews: this.prisma.savedView.count({ where: own }),
      visibilitySettings: this.prisma.visibilitySetting.count({ where: own }),
      devices: this.prisma.userDevice.count({ where: own }),
      apiKeys: this.prisma.apiKey.count({ where: own }),
      passkeys: this.prisma.webauthnCredential.count({ where: own }),
      recoveryCodes: this.prisma.mfaRecoveryCode.count({ where: own }),
      pushSubscriptions: this.prisma.pushSubscription.count({ where: own }),
      emailChanges: this.prisma.emailChangeRequest.count({ where: own }),
      emailedLinks: this.prisma.userToken.count({ where: own }),
      premiumPlans: this.prisma.userEntitlement.count({
        where: { userId, plan: "PREMIUM" },
      }),
      subscriptions: this.prisma.subscription.count({ where: own }),
      reviews: this.prisma.review.count({ where: own }),
      reviewRevisions: this.prisma.reviewRevision.count({
        where: { review: own },
      }),
      comments: this.prisma.comment.count({ where: { authorId: userId } }),
      // Items in the account's own solo lists go with those lists.
      listItemsAdded: this.prisma.listItem.count({
        where: {
          addedById: userId,
          NOT: { list: { userId, members: { none: {} } } },
        },
      }),
      reports: this.prisma.report.count({ where: { reporterId: userId } }),
      imports: this.prisma.importRun.count({ where: own }),
      securityEvents: this.prisma.securityEvent.count({ where: own }),
      moderationDecisions: this.prisma.moderationDecision.count({
        where: { subjectUserId: userId },
      }),
      removedContentCopies: this.prisma.moderationDecision.count({
        where: { subjectUserId: userId, contentSnapshot: { not: null } },
      }),
      sharedLists: this.prisma.list.findMany({
        where: { userId, members: { some: {} } },
        orderBy: { title: "asc" },
        select: {
          title: true,
          members: {
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { user: { select: { displayName: true } } },
          },
        },
      }),
    });

    const twoFactor =
      Number(rows.user?.totpEnabled ?? false) +
      Number(rows.user?.emailEnabled ?? false) +
      rows.recoveryCodes;

    return {
      sessions: rows.sessions,
      deleted: [
        { category: "LIBRARY", count: rows.library },
        { category: "EPISODE_WATCHES", count: rows.episodeWatches },
        {
          category: "MOVIE_REWATCHES",
          count: rows.movieRewatches + rows.seriesRewatches,
        },
        { category: "GAMES", count: rows.games },
        { category: "GAME_PLAYTHROUGHS", count: rows.gamePlaythroughs },
        { category: "GAME_SESSIONS", count: rows.gameSessions },
        { category: "BOOKS", count: rows.books },
        { category: "BOOK_READINGS", count: rows.bookReadings },
        { category: "BOOK_SESSIONS", count: rows.bookSessions },
        { category: "READING_GOALS", count: rows.readingGoals },
        { category: "SESSION_TIMER", count: rows.sessionTimers },
        { category: "MUSIC", count: rows.music },
        { category: "MUSIC_RELISTENS", count: rows.musicRelistens },
        { category: "PODCASTS", count: rows.podcasts },
        { category: "PODCAST_LISTENS", count: rows.podcastListens },
        { category: "LISTS", count: rows.soloLists },
        { category: "LIST_MEMBERSHIPS", count: rows.listMemberships },
        { category: "LIST_MUTES", count: rows.listMutes },
        { category: "FOLLOWS", count: rows.follows },
        { category: "BLOCKS", count: rows.blocks },
        {
          category: "REACTIONS",
          count:
            rows.reviewVotes + rows.commentReactions + rows.activityReactions,
        },
        { category: "NOTIFICATIONS", count: rows.notifications },
        { category: "ACTIVITY", count: rows.activity },
        { category: "PROGRESSION", count: rows.achievements },
        { category: "SAVED_VIEWS", count: rows.savedViews },
        { category: "VISIBILITY_SETTINGS", count: rows.visibilitySettings },
        { category: "DEVICES", count: rows.devices },
        { category: "API_KEYS", count: rows.apiKeys },
        { category: "PASSKEYS", count: rows.passkeys },
        { category: "TWO_FACTOR", count: twoFactor },
        { category: "PUSH_SUBSCRIPTIONS", count: rows.pushSubscriptions },
        {
          category: "PENDING_REQUESTS",
          count: rows.emailChanges + rows.emailedLinks,
        },
        { category: "PREMIUM", count: rows.premiumPlans + rows.subscriptions },
        { category: "REVIEW_REVISIONS", count: rows.reviewRevisions },
      ],
      anonymized: [
        { category: "REVIEWS", count: rows.reviews },
        { category: "COMMENTS", count: rows.comments },
        { category: "LIST_ITEMS_ADDED", count: rows.listItemsAdded },
        { category: "REPORTS", count: rows.reports },
        { category: "IMPORTS", count: rows.imports },
      ],
      transferredLists: rows.sharedLists.map((list) => ({
        title: list.title,
        newOwner: list.members[0].user.displayName,
      })),
      kept: [
        { category: "SECURITY_EVENTS", count: rows.securityEvents },
        { category: "MODERATION_DECISIONS", count: rows.moderationDecisions },
        {
          category: "REMOVED_CONTENT_COPIES",
          count: rows.removedContentCopies,
        },
      ],
    };
  }
}
