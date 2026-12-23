import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  COMMENT_TEXT_MAX_LENGTH,
  MESSAGE_TEXT_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import {
  type CatalogSource,
  GameSource,
  GameStatus,
  type MediaType,
  type WorkTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ChatService } from "../chat/chat.service";
import { ConversationService } from "../chat/conversation.service";
import { CommentService } from "../comments/comment.service";
import { AppException } from "../common/app.exception";
import { GameLibraryService } from "../games/game-library.service";
import { MediaLibraryService } from "../media/media-library.service";
import {
  type ActionClaims,
  NotificationAction,
  verifyAction,
} from "../notifications/notification-action";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { FollowService } from "../social/follow.service";
import { isSuspended } from "../users/suspension.util";

const CHAT_ACTIONS: ReadonlySet<NotificationAction> = new Set([
  NotificationAction.CHAT_REPLY,
  NotificationAction.CHAT_READ,
]);

const invalid = () =>
  new AppException(HttpStatus.NOT_FOUND, ErrorCode.NotificationActionInvalid);

/**
 * A button pressed on an Android notification (MOB-17), done for the
 * account the token was minted for, through the same services and checks
 * as in the app. No session: the token is the credential, and it stops
 * working once its push subscription is gone, once the notification it
 * announced is read or deleted, or, for a chat push, once the conversation is
 * read past the message it announced.
 */
@Injectable()
export class NotificationActionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly conversations: ConversationService,
    private readonly follows: FollowService,
    private readonly comments: CommentService,
    private readonly library: MediaLibraryService,
    private readonly games: GameLibraryService,
    private readonly notifications: NotificationService,
  ) {}

  async perform(token: string, text?: string): Promise<void> {
    const claims = verifyAction(token);
    if (!claims) throw invalid();

    const subscription = await this.prisma.pushSubscription.findUnique({
      where: { id: claims.subscriptionId },
      select: { user: { select: { id: true, suspendedUntil: true } } },
    });
    if (!subscription || isSuspended(subscription.user)) throw invalid();
    const userId = subscription.user.id;
    const { notificationId } = claims;

    if (
      CHAT_ACTIONS.has(claims.action) &&
      !(await this.chatUnread(userId, claims))
    ) {
      throw invalid();
    }

    // Claimed before acting, so two presses at once can't both act.
    if (
      notificationId &&
      !(await this.notifications.claimUnread(userId, notificationId))
    ) {
      throw invalid();
    }

    try {
      await this.dispatch(userId, claims, text?.trim());
    } catch (err) {
      if (notificationId) {
        // Deleted from the bell meanwhile: nothing to give back.
        await this.notifications
          .markUnread(userId, notificationId)
          .catch(() => undefined);
      }

      throw err;
    }
  }

  private async dispatch(
    userId: string,
    { action, target }: ActionClaims,
    text: string | undefined,
  ): Promise<void> {
    switch (action) {
      case NotificationAction.CHAT_REPLY:
        await this.chat.send(
          userId,
          target.conversationId!,
          requireText(text, MESSAGE_TEXT_MAX_LENGTH),
        );
        return;
      case NotificationAction.CHAT_READ:
        await this.conversations.markRead(userId, target.conversationId!);
        return;
      case NotificationAction.FOLLOW_ACCEPT:
        await this.follows.acceptRequest(userId, target.followId!);
        return;
      case NotificationAction.FOLLOW_REJECT:
        await this.follows.rejectRequest(userId, target.followId!);
        return;
      case NotificationAction.FOLLOW_BACK:
        await this.follows.follow(userId, target.username!);
        return;
      case NotificationAction.COMMENT_REPLY:
        await this.comments.create(userId, {
          targetType: target.targetType as WorkTargetType,
          targetId: target.targetId!,
          parentId: target.parentId,
          text: requireText(text, COMMENT_TEXT_MAX_LENGTH),
        });
        return;
      case NotificationAction.PLAN_WORK:
        // Planning a work the person has tracked since would overwrite
        // its status (a finished one back to planned).
        if (await this.tracks(userId, target)) return;

        if (target.domain === "game") {
          await this.games.upsertEntry(userId, {
            source: GameSource.IGDB,
            sourceId: target.sourceId!,
            status: GameStatus.BACKLOG,
          });
        } else {
          await this.library.upsertEntry(userId, {
            source: target.source as CatalogSource,
            sourceId: target.sourceId!,
            type: target.type as MediaType,
            status: "PLANNED",
          });
        }

        return;
      case NotificationAction.MARK_READ:
        // perform() marked the notification read before acting.
        return;
      case NotificationAction.TEST:
        return;
      case NotificationAction.TEST_FAILURE:
        throw invalid();
    }
  }

  /** Replying marks the conversation read, so a second press is refused. */
  private async chatUnread(
    userId: string,
    { target }: ActionClaims,
  ): Promise<boolean> {
    if (!target.conversationId || !target.messageId) return false;
    return this.conversations.isUnread(
      userId,
      target.conversationId,
      target.messageId,
    );
  }

  private async tracks(
    userId: string,
    target: Record<string, string>,
  ): Promise<boolean> {
    const entry =
      target.domain === "game"
        ? await this.prisma.gameEntry.findFirst({
            where: {
              userId,
              gameItem: {
                externalIds: {
                  some: {
                    source: GameSource.IGDB,
                    externalId: target.sourceId,
                  },
                },
              },
            },
            select: { id: true },
          })
        : await this.prisma.mediaEntry.findFirst({
            where: {
              userId,
              mediaItem: {
                externalIds: {
                  some: {
                    source: target.source as CatalogSource,
                    externalId: target.sourceId,
                    type: target.type as MediaType,
                  },
                },
              },
            },
            select: { id: true },
          });
    return entry !== null;
  }
}

// The controller's DTO only caps the longest kind of reply.
function requireText(text: string | undefined, maxLength: number): string {
  if (!text || text.length > maxLength) {
    throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.ValidationFailed);
  }

  return text;
}
