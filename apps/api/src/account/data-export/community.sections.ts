import type { WorkTargetType } from "@loomkeep/shared/enums";
import { DomainRegistry } from "../../library/domain-registry";
import { PrismaService } from "../../prisma/prisma.service";

export async function exportReviews(
  prisma: PrismaService,
  userId: string,
  registry: DomainRegistry,
) {
  const reviewRows = await prisma.review.findMany({
    where: { userId },
    include: { revisions: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "asc" },
  });
  const reviewTargetTitles = await reviewTitles(registry, reviewRows);

  return reviewRows.map((r) => ({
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
  }));
}

export async function exportReviewVotes(prisma: PrismaService, userId: string) {
  const reviewVoteRows = await prisma.reviewVote.findMany({
    where: { userId },
    include: { review: { select: { targetType: true, targetId: true } } },
    orderBy: { createdAt: "asc" },
  });

  return reviewVoteRows.map((v) => ({
    targetType: v.review.targetType as WorkTargetType,
    targetId: v.review.targetId,
    value: v.value,
    createdAt: v.createdAt.toISOString(),
  }));
}

export async function exportComments(prisma: PrismaService, userId: string) {
  const commentRows = await prisma.comment.findMany({
    where: { authorId: userId },
    orderBy: { createdAt: "asc" },
  });

  return commentRows.map((c) => ({
    targetType: c.targetType,
    targetId: c.targetId,
    parentId: c.parentId,
    text: c.text,
    spoilerTag: c.spoilerTag,
    edited: c.editedAt !== null,
    deletedAt: c.deletedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));
}

export async function exportCommentReactions(
  prisma: PrismaService,
  userId: string,
) {
  const commentReactionRows = await prisma.commentReaction.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return commentReactionRows.map((r) => ({
    commentId: r.commentId,
    emote: r.emote,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function exportActivityReactions(
  prisma: PrismaService,
  userId: string,
) {
  const activityReactionRows = await prisma.activityReaction.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return activityReactionRows.map((r) => ({
    eventId: r.eventId,
    emote: r.emote,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function exportConversations(
  prisma: PrismaService,
  userId: string,
) {
  const conversationRows = await prisma.conversationMember.findMany({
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
  });

  return conversationRows.map((c) => ({
    peerUsername:
      c.conversation.members.find((m) => m.userId !== userId)?.user.username ??
      null,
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
  }));
}

export async function exportLists(prisma: PrismaService, userId: string) {
  const listRows = await prisma.list.findMany({
    where: { userId },
    include: { items: { orderBy: { position: "asc" } } },
    orderBy: { createdAt: "asc" },
  });

  return listRows.map((l) => ({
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
  }));
}

export async function exportListMemberships(
  prisma: PrismaService,
  userId: string,
) {
  const listMemberRows = await prisma.listMember.findMany({
    where: { userId },
    include: {
      list: {
        select: { title: true, user: { select: { username: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return listMemberRows.map((m) => ({
    listTitle: m.list.title,
    listOwnerUsername: m.list.user.username,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function exportFollows(prisma: PrismaService, userId: string) {
  const [followingRows, followerRows] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: userId },
      include: { followee: { select: { username: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.follow.findMany({
      where: { followeeId: userId },
      include: { follower: { select: { username: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return {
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
  };
}

export async function exportBlocks(prisma: PrismaService, userId: string) {
  const blockingRows = await prisma.block.findMany({
    where: { blockerId: userId },
    include: { blocked: { select: { username: true } } },
    orderBy: { createdAt: "asc" },
  });

  return {
    blocking: blockingRows.map((b) => ({
      username: b.blocked.username,
      createdAt: b.createdAt.toISOString(),
    })),
  };
}

export async function exportReports(prisma: PrismaService, userId: string) {
  const reportRows = await prisma.report.findMany({
    where: { reporterId: userId },
    orderBy: { createdAt: "asc" },
  });

  return reportRows.map((r) => ({
    targetType: r.targetType,
    category: r.category,
    motif: r.motif,
    reason: r.reason,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
  }));
}

export async function exportListItemsAdded(
  prisma: PrismaService,
  userId: string,
) {
  const listItemAddedRows = await prisma.listItem.findMany({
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
  });

  return listItemAddedRows.map((item) => ({
    listTitle: item.list.title,
    listOwnerUsername: item.list.user.username,
    targetType: item.targetType as WorkTargetType,
    targetId: item.targetId,
    addedAt: item.addedAt.toISOString(),
  }));
}

export async function exportListMutes(prisma: PrismaService, userId: string) {
  const muteRows = await prisma.listNotificationMute.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, list: { select: { title: true } } },
  });

  return muteRows.map((mute) => ({
    listTitle: mute.list.title,
    mutedAt: mute.createdAt.toISOString(),
  }));
}

export async function exportCommentThreads(
  prisma: PrismaService,
  userId: string,
) {
  const threadRows = await prisma.commentThreadRead.findMany({
    where: { userId },
  });

  return threadRows.map((thread) => ({
    targetType: thread.targetType as WorkTargetType,
    targetId: thread.targetId,
    lastReadAt: thread.lastReadAt?.toISOString() ?? null,
    muted: thread.mutedAt !== null,
    pinned: thread.pinnedAt !== null,
    unfollowed: thread.unfollowedAt !== null,
  }));
}

export async function exportMentions(prisma: PrismaService, userId: string) {
  const mentionRows = await prisma.commentMention.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      comment: {
        select: { id: true, targetType: true, targetId: true },
      },
    },
  });

  return mentionRows.map((mention) => ({
    targetType: mention.comment.targetType as WorkTargetType,
    targetId: mention.comment.targetId,
    commentId: mention.comment.id,
    mentionedAt: mention.createdAt.toISOString(),
  }));
}

export async function exportReportsAboutMe(
  prisma: PrismaService,
  userId: string,
) {
  const reportsAboutMeRows = await prisma.report.findMany({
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
  });

  return reportsAboutMeRows.map((report) => ({
    targetType: report.targetType,
    category: report.category,
    motif: report.motif,
    status: report.status,
    createdAt: report.createdAt.toISOString(),
    resolvedAt: report.resolvedAt?.toISOString() ?? null,
  }));
}

export async function exportModerationDecisions(
  prisma: PrismaService,
  userId: string,
) {
  const moderationDecisionRows = await prisma.moderationDecision.findMany({
    where: { subjectUserId: userId },
    orderBy: { decidedAt: "asc" },
  });

  return moderationDecisionRows.map((m) => ({
    measure: m.measure,
    targetType: m.targetType,
    legalBasis: m.legalBasis,
    reasonCategory: m.reasonCategory,
    reasonMotif: m.reasonMotif,
    reasonText: m.reasonText,
    contentSnapshot: m.contentSnapshot,
    decidedAt: m.decidedAt.toISOString(),
  }));
}

/**
 * Best-effort title lookup for review targets, batched per catalogue
 * table. SEASON/EPISODE targets (not creatable from the UI yet) resolve to
 * null, same as unknown/removed items.
 */
async function reviewTitles(
  registry: DomainRegistry,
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
    registry.all().map(async (adapter) => {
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
