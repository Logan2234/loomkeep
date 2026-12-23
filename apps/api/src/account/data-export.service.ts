import { ErrorCode } from "@loomkeep/shared/catalog";
import type { SavedViewDomain } from "@loomkeep/shared/contracts";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { toUserDto, USER_DTO_INCLUDE } from "../auth/auth.service";
import { MFA_FACTORS_SELECT } from "../auth/mfa-factors.util";
import { AppException } from "../common/app.exception";
import { jsonObject } from "../common/json.util";
import { ensureUserEntitlement } from "../entitlements/user-entitlement.writer";
import { DomainRegistry } from "../library/domain-registry";
import { PrismaService } from "../prisma/prisma.service";
import type { SavedViewFiltersResponseDto } from "../saved-views/dto/saved-view.dto";
import type { DataExportLoanResponseDto } from "../users/dto/data-export/data-export-loan-response.dto";
import type { UserDataExportResponseDto } from "../users/dto/data-export/user-data-export-response.dto";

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
      include: {
        avatarImage: true,
        ...USER_DTO_INCLUDE,
        mfa: { select: { ...MFA_FACTORS_SELECT, passwordlessEnabled: true } },
      },
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    const [
      domainEntries,
      notifications,
      reviewRows,
      reviewVoteRows,
      commentRows,
      commentReactionRows,
      activityReactionRows,
      conversationRows,
      listRows,
      listMemberRows,
      followingRows,
      followerRows,
      blockingRows,
      reportRows,
      moderationDecisionRows,
      securityEventRows,
      deviceRows,
      visibilitySettingRows,
      entitlementRow,
      subscriptionRows,
      readingGoalRows,
      importRunRows,
      savedViewRows,
      subscriptionPriceRows,
      starterSkipRows,
      starterLotRows,
    ] = await Promise.all([
      this.registry.exportEntries(userId),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.review.findMany({
        where: { userId },
        include: { revisions: { orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.reviewVote.findMany({
        where: { userId },
        include: { review: { select: { targetType: true, targetId: true } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.comment.findMany({
        where: { authorId: userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.commentReaction.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.activityReaction.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.conversationMember.findMany({
        where: { userId },
        orderBy: { joinedAt: "asc" },
        select: {
          mutedAt: true,
          conversation: {
            select: {
              members: {
                select: { userId: true, user: { select: { username: true } } },
              },
              // Both sides, as the person received them: the other member's
              // messages are part of the exchange (portability guidelines
              // take a mailbox's received mail as the example). What that
              // member or the moderation took back stays out.
              messages: {
                where: { OR: [{ authorId: userId }, { deletedAt: null }] },
                orderBy: { createdAt: "asc" },
                include: {
                  replyTo: { select: { createdAt: true } },
                  embeds: {
                    orderBy: { position: "asc" },
                    select: { title: true, href: true },
                  },
                  reactions: { where: { userId }, select: { emote: true } },
                  poll: {
                    select: {
                      question: true,
                      options: {
                        orderBy: { position: "asc" },
                        select: { text: true },
                      },
                      votes: {
                        where: { userId },
                        select: { option: { select: { text: true } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.list.findMany({
        where: { userId },
        include: { items: { orderBy: { position: "asc" } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.listMember.findMany({
        where: { userId },
        include: {
          list: {
            select: { title: true, user: { select: { username: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.follow.findMany({
        where: { followerId: userId },
        include: { followee: { select: { username: true } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.follow.findMany({
        where: { followeeId: userId },
        include: { follower: { select: { username: true } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.block.findMany({
        where: { blockerId: userId },
        include: { blocked: { select: { username: true } } },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.report.findMany({
        where: { reporterId: userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.moderationDecision.findMany({
        where: { subjectUserId: userId },
        orderBy: { decidedAt: "asc" },
      }),
      this.prisma.securityEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.userDevice.findMany({
        where: { userId },
        orderBy: { firstSeenAt: "asc" },
      }),
      this.prisma.visibilitySetting.findMany({ where: { userId } }),
      ensureUserEntitlement(this.prisma, userId),
      this.prisma.subscription.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.readingGoal.findMany({
        where: { userId },
        orderBy: { year: "asc" },
      }),
      this.prisma.importRun.findMany({
        where: { userId },
        orderBy: { startedAt: "asc" },
      }),
      this.prisma.savedView.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.userSubscriptionPrice.findMany({
        where: { userId },
        orderBy: { providerId: "asc" },
      }),
      this.prisma.starterSkip.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.starterLot.findMany({
        where: { userId },
        orderBy: { domain: "asc" },
      }),
    ]);

    // Selected field by field: the key hash, the passkey's public key and the
    // push endpoint are credentials, not personal data to hand over.
    const [
      activityRows,
      score,
      xpRows,
      achievementRows,
      apiKeyRows,
      passkeyRows,
      pushRows,
      listItemAddedRows,
      timer,
      sessionRows,
      pendingEmailChange,
      invitation,
      muteRows,
      threadRows,
      mentionRows,
      reportsAboutMeRows,
      loanRows,
    ] = await Promise.all([
      this.prisma.activityEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          type: true,
          domain: true,
          title: true,
          href: true,
          createdAt: true,
        },
      }),
      this.prisma.userScore.findUnique({
        where: { userId },
        select: { xp: true },
      }),
      this.prisma.xpEntry.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          reason: true,
          amount: true,
          createdAt: true,
          revokedAt: true,
        },
      }),
      this.prisma.userAchievement.findMany({
        where: { userId },
        orderBy: { unlockedAt: "asc" },
        select: { key: true, unlockedAt: true },
      }),
      this.prisma.apiKey.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          name: true,
          suffix: true,
          scopes: true,
          createdAt: true,
          lastUsedAt: true,
          expiresAt: true,
        },
      }),
      this.prisma.webauthnCredential.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          name: true,
          deviceType: true,
          createdAt: true,
          lastUsedAt: true,
        },
      }),
      this.prisma.pushSubscription.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { userAgent: true, createdAt: true },
      }),
      this.prisma.listItem.findMany({
        where: { addedById: userId, list: { userId: { not: userId } } },
        orderBy: { addedAt: "asc" },
        select: {
          targetType: true,
          targetId: true,
          addedAt: true,
          list: {
            select: { title: true, user: { select: { username: true } } },
          },
        },
      }),
      this.prisma.sessionTimer.findUnique({
        where: { userId },
        select: {
          domain: true,
          startedAt: true,
          pausedAt: true,
          accumulatedSeconds: true,
          gameEntry: { select: { gameItem: { select: { title: true } } } },
          bookEntry: { select: { bookItem: { select: { title: true } } } },
        },
      }),
      this.prisma.refreshToken.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          userAgent: true,
          createdAt: true,
          lastUsedAt: true,
          expiresAt: true,
        },
      }),
      this.prisma.emailChangeRequest.findFirst({
        where: { userId, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: { newEmail: true, expiresAt: true },
      }),
      this.prisma.invitation.findFirst({
        where: { redeemedBy: { some: { id: userId } } },
        select: { label: true, createdBy: { select: { displayName: true } } },
      }),
      this.prisma.listNotificationMute.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true, list: { select: { title: true } } },
      }),
      this.prisma.commentThreadRead.findMany({ where: { userId } }),
      this.prisma.commentMention.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          createdAt: true,
          comment: {
            select: { id: true, targetType: true, targetId: true },
          },
        },
      }),
      this.prisma.report.findMany({
        where: { targetOwnerId: userId },
        orderBy: { createdAt: "asc" },
        select: {
          targetType: true,
          category: true,
          motif: true,
          status: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
      this.prisma.loan.findMany({
        where: {
          OR: [
            { mediaEntry: { userId } },
            { gameEntry: { userId } },
            { bookEntry: { userId } },
            { musicEntry: { userId } },
          ],
        },
        orderBy: { createdAt: "asc" },
        select: {
          direction: true,
          person: true,
          since: true,
          returnedAt: true,
          mediaEntry: { select: { mediaItem: { select: { title: true } } } },
          gameEntry: { select: { gameItem: { select: { title: true } } } },
          bookEntry: { select: { bookItem: { select: { title: true } } } },
          musicEntry: { select: { musicItem: { select: { title: true } } } },
        },
      }),
    ]);

    const reviewTargetTitles = await this.resolveReviewTargetTitles([
      ...reviewRows.map((r) => ({
        targetType: r.targetType,
        targetId: r.targetId,
      })),
      ...reviewVoteRows.map((v) => ({
        targetType: v.review.targetType,
        targetId: v.review.targetId,
      })),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      account: toUserDto(user),
      accountRecord: {
        termsAcceptedAt: user.consent?.acceptedTermsAt?.toISOString() ?? null,
        ageCertifiedAt: user.consent?.certifiedAgeAt?.toISOString() ?? null,
        newsletterOptInAt:
          user.consent?.newsletterOptInAt?.toISOString() ?? null,
        newsletterOptOutAt:
          user.consent?.newsletterOptOutAt?.toISOString() ?? null,
        lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
        suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
        equippedBadgeKeys: user.equippedBadgeKeys ?? [],
        acquisitionSourceOther: user.onboarding?.acquisitionSourceOther ?? null,
        avatar: user.avatarImage
          ? {
              mimeType: user.avatarImage.mimeType,
              base64: Buffer.from(user.avatarImage.data).toString("base64"),
            }
          : null,
        pendingEmailChange: pendingEmailChange
          ? {
              newEmail: pendingEmailChange.newEmail,
              expiresAt: pendingEmailChange.expiresAt.toISOString(),
            }
          : null,
        invitation: invitation
          ? {
              label: invitation.label,
              invitedBy: invitation.createdBy?.displayName ?? null,
            }
          : null,
        passwordlessEnabled: user.mfa?.passwordlessEnabled ?? false,
        deletionScheduledFor: user.deletionScheduledFor?.toISOString() ?? null,
        deletionReason: user.deletionReason,
      },
      ...domainEntries,
      // Reserved keys for the planned podcasts/board-games domains — no backing
      // tables yet, so always empty (keeps the export shape stable ahead of P3).
      podcasts: [],
      boardGames: [],
      notifications: notifications.map((n) => ({
        type: n.type,
        title: n.title,
        body: n.body,
        url: n.url,
        data: jsonObject(n.data),
        createdAt: n.createdAt.toISOString(),
        readAt: n.readAt?.toISOString() ?? null,
      })),
      reviews: reviewRows.map((r) => ({
        targetType: r.targetType as WorkTargetType,
        targetId: r.targetId,
        targetTitle:
          reviewTargetTitles.get(`${r.targetType}:${r.targetId}`) ?? null,
        rating: r.rating,
        text: r.text,
        visibility: r.visibility,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        revisions: r.revisions.map((rev) => ({
          rating: rev.rating,
          text: rev.text,
          createdAt: rev.createdAt.toISOString(),
        })),
      })),
      reviewVotes: reviewVoteRows.map((v) => ({
        targetType: v.review.targetType as WorkTargetType,
        targetId: v.review.targetId,
        value: v.value,
        createdAt: v.createdAt.toISOString(),
      })),
      comments: commentRows.map((c) => ({
        targetType: c.targetType,
        targetId: c.targetId,
        parentId: c.parentId,
        text: c.text,
        spoilerTag: c.spoilerTag,
        edited: c.editedAt !== null,
        deletedAt: c.deletedAt?.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      commentReactions: commentReactionRows.map((r) => ({
        commentId: r.commentId,
        emote: r.emote,
        createdAt: r.createdAt.toISOString(),
      })),
      activityReactions: activityReactionRows.map((r) => ({
        eventId: r.eventId,
        emote: r.emote,
        createdAt: r.createdAt.toISOString(),
      })),
      conversations: conversationRows.map((c) => ({
        peerUsername:
          c.conversation.members.find((m) => m.userId !== userId)?.user
            .username ?? null,
        muted: c.mutedAt !== null,
        messages: c.conversation.messages.map((m) => ({
          mine: m.authorId === userId,
          text: m.text,
          spoiler: m.spoiler,
          edited: m.editedAt !== null,
          deletedAt: m.deletedAt?.toISOString() ?? null,
          createdAt: m.createdAt.toISOString(),
          forwarded: m.forwarded,
          replyToSentAt: m.replyTo?.createdAt.toISOString() ?? null,
          works: m.embeds,
          myReaction: m.reactions[0]?.emote ?? null,
          poll: m.poll
            ? {
                question: m.poll.question,
                options: m.poll.options.map((option) => option.text),
                myVote: m.poll.votes[0]?.option.text ?? null,
              }
            : null,
        })),
      })),
      lists: listRows.map((l) => ({
        title: l.title,
        description: l.description,
        kind: l.kind,
        visibility: l.visibility,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
        items: l.items.map((i) => ({
          targetType: i.targetType as WorkTargetType,
          targetId: i.targetId,
          position: i.position,
          addedAt: i.addedAt.toISOString(),
          note: i.note,
        })),
      })),
      listMemberships: listMemberRows.map((m) => ({
        listTitle: m.list.title,
        listOwnerUsername: m.list.user.username,
        createdAt: m.createdAt.toISOString(),
      })),
      follows: {
        following: followingRows.map((f) => ({
          username: f.followee.username,
          status: f.status,
          createdAt: f.createdAt.toISOString(),
        })),
        followers: followerRows.map((f) => ({
          username: f.follower.username,
          status: f.status,
          createdAt: f.createdAt.toISOString(),
        })),
      },
      blocks: {
        blocking: blockingRows.map((b) => ({
          username: b.blocked.username,
          createdAt: b.createdAt.toISOString(),
        })),
      },
      reports: reportRows.map((r) => ({
        targetType: r.targetType,
        category: r.category,
        motif: r.motif,
        reason: r.reason,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        resolvedAt: r.resolvedAt?.toISOString() ?? null,
      })),
      moderationDecisions: moderationDecisionRows.map((m) => ({
        measure: m.measure,
        targetType: m.targetType,
        legalBasis: m.legalBasis,
        reasonCategory: m.reasonCategory,
        reasonMotif: m.reasonMotif,
        reasonText: m.reasonText,
        contentSnapshot: m.contentSnapshot,
        decidedAt: m.decidedAt.toISOString(),
      })),
      securityEvents: securityEventRows.map((s) => ({
        type: s.type,
        identifier: s.identifier ?? user.email,
        detail: s.detail,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt.toISOString(),
      })),
      devices: deviceRows.map((d) => ({
        deviceKey: d.deviceKey,
        userAgent: d.userAgent,
        firstSeenAt: d.firstSeenAt.toISOString(),
        lastSeenAt: d.lastSeenAt.toISOString(),
      })),
      visibilitySettings: visibilitySettingRows.map((v) => ({
        domain: v.domain,
        facet: v.facet,
        audience: v.audience,
      })),
      entitlement: {
        plan: entitlementRow.plan,
        source: entitlementRow.source,
        grantedAt: entitlementRow.grantedAt?.toISOString() ?? null,
        expiresAt: entitlementRow.expiresAt?.toISOString() ?? null,
        overrides: jsonObject(entitlementRow.overrides),
      },
      subscriptions: subscriptionRows.map((s) => ({
        provider: s.provider,
        status: s.status,
        currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: s.cancelAtPeriodEnd,
        canceledAt: s.canceledAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      readingGoals: readingGoalRows.map((g) => ({
        year: g.year,
        target: g.target,
        createdAt: g.createdAt.toISOString(),
        updatedAt: g.updatedAt.toISOString(),
      })),
      subscriptionPrices: subscriptionPriceRows.map((p) => ({
        providerId: p.providerId,
        amountMinor: p.amountMinor,
        currency: p.currency,
        updatedAt: p.updatedAt.toISOString(),
      })),
      importRuns: importRunRows.map((i) => ({
        sourceId: i.sourceId,
        status: i.status,
        itemCount: i.itemCount,
        overwrite: i.overwrite,
        summary: i.summary,
        error: i.error,
        startedAt: i.startedAt.toISOString(),
        finishedAt: i.finishedAt.toISOString(),
      })),
      savedViews: savedViewRows.map((v) => ({
        id: v.id,
        name: v.name,
        domain: v.domain as SavedViewDomain,
        filters: v.filters as SavedViewFiltersResponseDto,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      })),
      starterSkips: starterSkipRows.map((skip) => ({
        kind: skip.kind,
        sourceId: skip.sourceId,
        createdAt: skip.createdAt.toISOString(),
      })),
      starterLots: starterLotRows.map((lots) => ({
        domain: lots.domain,
        finished: lots.finished,
      })),
      activity: activityRows.map((event) => ({
        type: event.type,
        domain: event.domain,
        title: event.title,
        href: event.href,
        createdAt: event.createdAt.toISOString(),
      })),
      progression: {
        xp: score?.xp ?? 0,
        xpEntries: xpRows.map((entry) => ({
          reason: entry.reason,
          amount: entry.amount,
          createdAt: entry.createdAt.toISOString(),
          revokedAt: entry.revokedAt?.toISOString() ?? null,
        })),
        achievements: achievementRows.map((achievement) => ({
          key: achievement.key,
          unlockedAt: achievement.unlockedAt.toISOString(),
        })),
      },
      apiKeys: apiKeyRows.map((key) => ({
        name: key.name,
        suffix: key.suffix,
        scopes: key.scopes,
        createdAt: key.createdAt.toISOString(),
        lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
        expiresAt: key.expiresAt?.toISOString() ?? null,
      })),
      passkeys: passkeyRows.map((passkey) => ({
        name: passkey.name,
        deviceType: passkey.deviceType,
        createdAt: passkey.createdAt.toISOString(),
        lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
      })),
      pushSubscriptions: pushRows.map((subscription) => ({
        userAgent: subscription.userAgent,
        createdAt: subscription.createdAt.toISOString(),
      })),
      listItemsAdded: listItemAddedRows.map((item) => ({
        listTitle: item.list.title,
        listOwnerUsername: item.list.user.username,
        targetType: item.targetType as WorkTargetType,
        targetId: item.targetId,
        addedAt: item.addedAt.toISOString(),
      })),
      sessionTimer: timer
        ? {
            domain: timer.domain,
            title:
              timer.gameEntry?.gameItem.title ??
              timer.bookEntry?.bookItem.title ??
              null,
            startedAt: timer.startedAt.toISOString(),
            pausedAt: timer.pausedAt?.toISOString() ?? null,
            accumulatedSeconds: timer.accumulatedSeconds,
          }
        : null,
      sessions: sessionRows.map((session) => ({
        userAgent: session.userAgent,
        createdAt: session.createdAt.toISOString(),
        lastUsedAt: session.lastUsedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      })),
      listMutes: muteRows.map((mute) => ({
        listTitle: mute.list.title,
        mutedAt: mute.createdAt.toISOString(),
      })),
      commentThreads: threadRows.map((thread) => ({
        targetType: thread.targetType as WorkTargetType,
        targetId: thread.targetId,
        lastReadAt: thread.lastReadAt?.toISOString() ?? null,
        muted: thread.mutedAt !== null,
        pinned: thread.pinnedAt !== null,
        unfollowed: thread.unfollowedAt !== null,
      })),
      mentions: mentionRows.map((mention) => ({
        targetType: mention.comment.targetType as WorkTargetType,
        targetId: mention.comment.targetId,
        commentId: mention.comment.id,
        mentionedAt: mention.createdAt.toISOString(),
      })),
      reportsAboutMe: reportsAboutMeRows.map((report) => ({
        targetType: report.targetType,
        category: report.category,
        motif: report.motif,
        status: report.status,
        createdAt: report.createdAt.toISOString(),
        resolvedAt: report.resolvedAt?.toISOString() ?? null,
      })),
      loans: loanRows.map((loan) => loanOf(loan)),
    };
  }

  /**
   * Best-effort title lookup for review/vote targets, batched per catalogue
   * table. SEASON/EPISODE targets (not creatable from the UI yet) resolve to
   * null, same as unknown/removed items.
   */
  private async resolveReviewTargetTitles(
    targets: { targetType: string; targetId: string }[],
  ): Promise<Map<string, string>> {
    const idsByType = new Map<string, Set<string>>();

    for (const t of targets) {
      const set = idsByType.get(t.targetType) ?? new Set<string>();
      set.add(t.targetId);
      idsByType.set(t.targetType, set);
    }

    const map = new Map<string, string>();
    const titles = await Promise.all(
      this.registry.all().map(async (adapter) => {
        const type = adapter.reviewTargetType;
        const ids = [...(idsByType.get(type) ?? [])];
        return { type, titles: await adapter.itemTitles(ids) };
      }),
    );

    for (const { type, titles: byId } of titles) {
      for (const [id, title] of byId) map.set(`${type}:${id}`, title);
    }

    return map;
  }
}

interface LoanRow {
  direction: DataExportLoanResponseDto["direction"];
  person: string | null;
  since: Date | null;
  returnedAt: Date | null;
  mediaEntry: { mediaItem: { title: string } } | null;
  gameEntry: { gameItem: { title: string } } | null;
  bookEntry: { bookItem: { title: string } } | null;
  musicEntry: { musicItem: { title: string } } | null;
}

function loanOf(loan: LoanRow): DataExportLoanResponseDto {
  const [domain, title] = loan.mediaEntry
    ? (["MEDIA", loan.mediaEntry.mediaItem.title] as const)
    : loan.gameEntry
      ? (["GAMES", loan.gameEntry.gameItem.title] as const)
      : loan.bookEntry
        ? (["BOOKS", loan.bookEntry.bookItem.title] as const)
        : (["MUSIC", loan.musicEntry?.musicItem.title ?? ""] as const);
  return {
    domain,
    title,
    direction: loan.direction,
    person: loan.person,
    since: loan.since?.toISOString().slice(0, 10) ?? null,
    returnedAt: loan.returnedAt?.toISOString() ?? null,
  };
}
