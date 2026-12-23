import {
  COMMENT_REACTION_NOTIFY_THRESHOLD,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import { NotificationType, type WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EventsGateway } from "../events/events.gateway";
import { isChatEnabled } from "../instance-settings/chat.config";
import { NotificationAction } from "../notifications/notification-action";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import { resolveWorkLink } from "../work/work-href.util";
import { isMasked } from "./comment-mask.util";
import { COMMENT_EXCERPT_LENGTH, type CommentRow } from "./comment.queries";

/**
 * Who hears of a comment: the author answered, the members mentioned, those
 * following the discussion, and the author whose comment gathers reactions.
 */
@Injectable()
export class CommentNotifierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
    private readonly blocks: BlockService,
    private readonly events: EventsGateway,
  ) {}

  /**
   * With Messages on, a work's discussion lives in its "Œuvres" tab:
   * writing in it reads it, and everyone else following it — who wrote or
   * was mentioned in it — sees it move.
   */
  async followThread(
    authorId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    if (!isChatEnabled(this.config)) return;

    const lastReadAt = new Date();
    await this.prisma.commentThreadRead.upsert({
      where: {
        userId_targetType_targetId: { userId: authorId, targetType, targetId },
      },
      update: { lastReadAt },
      create: { userId: authorId, targetType, targetId, lastReadAt },
    });

    const [authors, mentioned] = await Promise.all([
      this.prisma.comment.findMany({
        where: { targetType, targetId, authorId: { not: null } },
        distinct: ["authorId"],
        select: { authorId: true },
      }),
      this.prisma.commentMention.findMany({
        where: { comment: { targetType, targetId } },
        distinct: ["userId"],
        select: { userId: true },
      }),
    ]);
    const followers = new Set([
      ...authors.flatMap((a) => (a.authorId ? [a.authorId] : [])),
      ...mentioned.map((m) => m.userId),
    ]);
    followers.delete(authorId);

    for (const userId of followers) {
      this.events.emitToUser(userId, RealtimeEvent.CHAT_WORK_ACTIVITY, {
        targetType,
        targetId,
      });
    }
  }

  async notifyOnCreate(
    authorId: string,
    row: CommentRow,
    parent: { id: string; authorId: string | null } | null,
    mentionedUserIds: string[],
  ): Promise<void> {
    const notifiedIds = new Set<string>([authorId]);

    if (parent?.authorId && !notifiedIds.has(parent.authorId)) {
      if (await this.mayNotify(authorId, parent.authorId)) {
        await this.notify(parent.authorId, row, NotificationType.COMMENT_REPLY);
        notifiedIds.add(parent.authorId);
      }
    }

    for (const userId of mentionedUserIds) {
      if (notifiedIds.has(userId)) continue;

      if (await this.mayNotify(authorId, userId)) {
        await this.notify(userId, row, NotificationType.COMMENT_MENTION);
        notifiedIds.add(userId);
      }
    }
  }

  /** A block in either direction neutralizes the notification. */
  private async mayNotify(
    actorId: string,
    recipientId: string,
  ): Promise<boolean> {
    return !(await this.blocks.isBlockedEitherWay(actorId, recipientId));
  }

  private async notify(
    recipientId: string,
    row: CommentRow,
    type:
      | typeof NotificationType.COMMENT_REPLY
      | typeof NotificationType.COMMENT_MENTION,
  ): Promise<void> {
    // Guard only — a freshly created comment always has its author attached
    // (the acting, authenticated user), so this never actually fires.
    if (!row.author) return;

    const work = await resolveWorkLink(
      this.prisma,
      row.targetType,
      row.targetId,
    );
    const masked = isMasked(row.targetType, row.spoilerTag);

    await this.notifications.create({
      userId: recipientId,
      type,
      title: row.author.displayName,
      body: masked ? null : (row.text ?? "").slice(0, COMMENT_EXCERPT_LENGTH),
      url: work
        ? `${work.href}?comment=${row.id}&commentTarget=${row.targetType}:${row.targetId}`
        : null,
      dedupeKey: `${type.toLowerCase()}:${row.id}:${recipientId}`,
      actorId: row.author.id,
      data: {
        actorUsername: row.author.username,
        actorDisplayName: row.author.displayName,
        workTitle: work?.title ?? null,
      },
      // Replies stay one level deep: answering a reply answers its thread.
      pushActions: (copy) => [
        {
          action: NotificationAction.COMMENT_REPLY,
          label: copy.pushActions.reply,
          replyHint: copy.pushActions.replyHint,
          target: {
            targetType: row.targetType,
            targetId: row.targetId,
            parentId: row.parentId ?? row.id,
          },
        },
      ],
    });
  }

  async maybeNotifyReactionThreshold(
    commentId: string,
    authorId: string | null,
  ): Promise<void> {
    // A deleted author can't receive notifications.
    if (!authorId) return;

    const count = await this.prisma.commentReaction.count({
      where: { commentId },
    });
    if (count !== COMMENT_REACTION_NOTIFY_THRESHOLD) return;

    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { targetType: true, targetId: true },
    });
    if (!comment) return;

    const work = await resolveWorkLink(
      this.prisma,
      comment.targetType,
      comment.targetId,
    );

    const copy = (await this.notifications.copyFor(authorId)).commentReactions;

    await this.notifications.create({
      userId: authorId,
      type: NotificationType.COMMENT_REACTIONS,
      title: copy.title,
      body: copy.body(COMMENT_REACTION_NOTIFY_THRESHOLD),
      url: work
        ? `${work.href}?comment=${commentId}&commentTarget=${comment.targetType}:${comment.targetId}`
        : null,
      dedupeKey: `reactions:${commentId}:${COMMENT_REACTION_NOTIFY_THRESHOLD}`,
      data: {
        count: COMMENT_REACTION_NOTIFY_THRESHOLD,
        workTitle: work?.title ?? null,
      },
    });
  }
}
