import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { toUserDto, USER_DTO_INCLUDE } from "../auth/auth.service";
import { MFA_FACTORS_SELECT } from "../auth/mfa-factors.util";
import { AppException } from "../common/app.exception";
import { allOf } from "../common/async.util";
import { DomainRegistry } from "../library/domain-registry";
import { PrismaService } from "../prisma/prisma.service";
import type { UserDataExportResponseDto } from "../users/dto/data-export/user-data-export-response.dto";
import {
  exportAccountRecord,
  exportApiKeys,
  exportDevices,
  exportEntitlement,
  exportPasskeys,
  exportPushSubscriptions,
  exportSecurityEvents,
  exportSessions,
  exportSubscriptionPrices,
  exportSubscriptions,
  exportVisibilitySettings,
} from "./data-export/account.sections";
import {
  exportActivity,
  exportImportRuns,
  exportLoans,
  exportNotifications,
  exportProgression,
  exportReadingGoals,
  exportSavedViews,
  exportSessionTimer,
  exportStarterLots,
  exportStarterSkips,
} from "./data-export/activity.sections";
import {
  exportActivityReactions,
  exportBlocks,
  exportCommentReactions,
  exportComments,
  exportCommentThreads,
  exportConversations,
  exportFollows,
  exportListItemsAdded,
  exportListMemberships,
  exportListMutes,
  exportLists,
  exportMentions,
  exportModerationDecisions,
  exportReports,
  exportReportsAboutMe,
  exportReviews,
  exportReviewVotes,
} from "./data-export/community.sections";

const EXPORTED_USER_INCLUDE = {
  avatarImage: true,
  ...USER_DTO_INCLUDE,
  mfa: { select: { ...MFA_FACTORS_SELECT, passwordlessEnabled: true } },
} satisfies Prisma.UserInclude;

export type ExportedUser = Prisma.UserGetPayload<{
  include: typeof EXPORTED_USER_INCLUDE;
}>;

/**
 * Builds the full portable data dump (GDPR "download my data"). Shared by the
 * self-service export (`UsersController.exportData`, always the caller's own
 * account) and the admin-triggered export (`AdminUsersController`, any account) so
 * the two never drift out of sync.
 */
@Injectable()
export class DataExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: DomainRegistry,
  ) {}

  async buildExport(userId: string): Promise<UserDataExportResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: EXPORTED_USER_INCLUDE,
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    const { accountRecord, domainEntries, ...sections } = await allOf({
      domainEntries: this.registry.exportEntries(userId),
      accountRecord: exportAccountRecord(this.prisma, userId, user),
      notifications: exportNotifications(this.prisma, userId),
      reviews: exportReviews(this.prisma, userId, this.registry),
      reviewVotes: exportReviewVotes(this.prisma, userId),
      comments: exportComments(this.prisma, userId),
      commentReactions: exportCommentReactions(this.prisma, userId),
      activityReactions: exportActivityReactions(this.prisma, userId),
      conversations: exportConversations(this.prisma, userId),
      lists: exportLists(this.prisma, userId),
      listMemberships: exportListMemberships(this.prisma, userId),
      follows: exportFollows(this.prisma, userId),
      blocks: exportBlocks(this.prisma, userId),
      reports: exportReports(this.prisma, userId),
      moderationDecisions: exportModerationDecisions(this.prisma, userId),
      securityEvents: exportSecurityEvents(this.prisma, userId, user.email),
      devices: exportDevices(this.prisma, userId),
      visibilitySettings: exportVisibilitySettings(this.prisma, userId),
      entitlement: exportEntitlement(this.prisma, userId),
      subscriptions: exportSubscriptions(this.prisma, userId),
      readingGoals: exportReadingGoals(this.prisma, userId),
      subscriptionPrices: exportSubscriptionPrices(this.prisma, userId),
      importRuns: exportImportRuns(this.prisma, userId),
      savedViews: exportSavedViews(this.prisma, userId),
      starterSkips: exportStarterSkips(this.prisma, userId),
      starterLots: exportStarterLots(this.prisma, userId),
      activity: exportActivity(this.prisma, userId),
      progression: exportProgression(this.prisma, userId),
      apiKeys: exportApiKeys(this.prisma, userId),
      passkeys: exportPasskeys(this.prisma, userId),
      pushSubscriptions: exportPushSubscriptions(this.prisma, userId),
      listItemsAdded: exportListItemsAdded(this.prisma, userId),
      sessionTimer: exportSessionTimer(this.prisma, userId),
      sessions: exportSessions(this.prisma, userId),
      listMutes: exportListMutes(this.prisma, userId),
      commentThreads: exportCommentThreads(this.prisma, userId),
      mentions: exportMentions(this.prisma, userId),
      reportsAboutMe: exportReportsAboutMe(this.prisma, userId),
      loans: exportLoans(this.prisma, userId),
    });

    return {
      exportedAt: new Date().toISOString(),
      account: toUserDto(user),
      accountRecord,
      ...domainEntries,
      // Reserved keys for the planned podcasts/board-games domains — no backing
      // tables yet, so always empty (keeps the export shape stable ahead of P3).
      podcasts: [],
      boardGames: [],
      ...sections,
    };
  }
}
