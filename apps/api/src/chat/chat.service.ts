import {
  AlertGroup,
  ErrorCode,
  isAlertEnabled,
} from "@loomkeep/shared/catalog";
import {
  CHAT_SEARCH_LIMIT,
  CHAT_SEARCH_MIN_LENGTH,
  type ChatMessageEvent,
  type MessageWorkKind,
  type PagedResult,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import { type Domain, type Emote } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { readAlertPrefs } from "../notifications/alert-prefs.util";
import { NotificationAction } from "../notifications/notification-action";
import { notificationCopy } from "../notifications/notification-copy";
import { avatarPath } from "../notifications/push-image";
import { PushService } from "../notifications/push.service";
import { savedCoverUrl } from "../podcasts/podcast-cover.util";
import { PrismaService } from "../prisma/prisma.service";
import { isSuspended } from "../users/suspension.util";
import type { WorkCard } from "./chat-work.service";
import {
  type Membership,
  MESSAGE_INCLUDE,
  type MessageRow,
  peerOf,
} from "./chat.queries";
import { ConversationService } from "./conversation.service";
import type {
  ConversationResponseDto,
  ConversationWorkResponseDto,
  MessageResponseDto,
} from "./dto/chat-response.dto";
import { MessageCardService } from "./message-card.service";
import { toMessageDto } from "./message.mapper";

/** Pins a conversation keeps, at most. */
const PINNED_MESSAGES_MAX = 50;

export const MESSAGE_PAGE_SIZE = 40;

/** A message's chat-command data, as `MessageCommand` stores it. */
type CommandData = Omit<Prisma.MessageCommandUncheckedCreateInput, "messageId">;

/** A plain message gets no `MessageCommand` row. */
function hasCommand(
  command: CommandData | null | undefined,
): command is CommandData {
  if (!command) return false;
  const { whereWork, ...rest } = command;
  return (
    whereWork === true ||
    Object.values(rest).some((v) => v !== null && v !== undefined)
  );
}

/** What a message carries besides its text. */
export type MessageAttachment = {
  /** The card attached by hand (or drawn by /pick), which lets `text` be empty. */
  work?: WorkCard | null;
  reviewId?: string;
  listId?: string;
  /** /poll, its works already turned into cards. */
  poll?: PollDraft;
  /** /saga, checked to be a saga the author can see. */
  saga?: { domain: Domain; key: string };
  /** /pick: what `work` was drawn from. */
  pick?: { domain: Domain; shared: boolean; count: number };
  /** /where: where `work` can be watched. */
  where?: boolean;
  /** The message answered, by id. */
  replyToId?: string;
};

export type PollDraft = {
  question: string;
  options: { text: string; work: WorkCard | null }[];
};

/** What the /saga and /where cards read of their message. */
export type CommandMessage = {
  id: string;
  sagaDomain: Domain | null;
  sagaKey: string | null;
  whereWork: boolean;
  /** The first card: the work /where is about. */
  work: { targetType: string; targetId: string; href: string } | null;
  /** The conversation's members, the viewer among them. */
  memberIds: string[];
};

/** The messages of a conversation; the conversations themselves are ConversationService's. */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsGateway,
    private readonly push: PushService,
    private readonly conversations: ConversationService,
    private readonly cards: MessageCardService,
  ) {}

  /** Newest first; the client reverses each page for display. */
  async messages(
    viewerId: string,
    conversationId: string,
    page: ParsedPage,
  ): Promise<PagedResult<MessageResponseDto>> {
    await this.conversations.membership(viewerId, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.skip,
      take: page.take + 1,
      include: MESSAGE_INCLUDE,
    });
    const { items, hasMore } = toPagedResult(rows, page.limit);
    const cards = await this.cards.cardsFor(viewerId, items);
    return {
      items: items.map((row) => toMessageDto(row, viewerId, cards)),
      hasMore,
    };
  }

  /** An attachment lets `text` be empty. */
  async send(
    authorId: string,
    conversationId: string,
    text: string | null,
    spoiler = false,
    {
      work = null,
      reviewId,
      listId,
      poll,
      saga,
      pick,
      where = false,
      replyToId,
    }: MessageAttachment = {},
  ): Promise<MessageResponseDto> {
    const membership = await this.conversations.membership(
      authorId,
      conversationId,
    );
    if (reviewId) await this.cards.ensureOwnReview(authorId, reviewId);
    if (replyToId) await this.ensureQuotable(conversationId, replyToId);

    if (listId) {
      const peer = peerOf(membership, authorId);
      await this.cards.ensureSharedList(listId, [authorId, peer?.userId]);
    }

    const row = await this.deliver(authorId, membership, {
      text,
      spoiler,
      replyToId,
      embeds: work ? [{ ...work, position: 0 }] : [],
      poll,
      command: {
        reviewId,
        listId,
        sagaDomain: saga?.domain,
        sagaKey: saga?.key,
        pickDomain: pick?.domain,
        pickShared: pick?.shared,
        pickCount: pick?.count,
        whereWork: where,
      },
    });
    return this.cards.dtoFor(row, authorId);
  }

  private async deliver(
    authorId: string,
    membership: Membership,
    message: {
      text: string | null;
      spoiler: boolean;
      forwarded?: boolean;
      replyToId?: string;
      // A forwarded card whose work was deleted keeps its snapshot, with no
      // target (docs/adr/0003-data-model.md).
      embeds: (Omit<WorkCard, "targetType" | "targetId"> & {
        targetType: WorkCard["targetType"] | null;
        targetId: string | null;
        position: number;
      })[];
      poll?: PollDraft;
      command?: CommandData | null;
    },
  ): Promise<MessageRow> {
    const { conversationId } = membership;
    const peer = peerOf(membership, authorId);
    await this.conversations.ensureWritable(authorId, peer);

    const now = new Date();
    const [row] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId,
          authorId,
          text: message.text,
          spoiler: message.spoiler,
          forwarded: message.forwarded ?? false,
          replyToId: message.replyToId,
          command: hasCommand(message.command)
            ? { create: message.command }
            : undefined,
          poll: message.poll
            ? {
                create: {
                  question: message.poll.question,
                  options: {
                    create: message.poll.options.map((option, position) => ({
                      position,
                      text: option.work?.title ?? option.text,
                      href: option.work?.href,
                      imageUrl: option.work?.imageUrl,
                    })),
                  },
                },
              }
            : undefined,
          createdAt: now,
          embeds:
            message.embeds.length > 0 ? { create: message.embeds } : undefined,
        },
        include: MESSAGE_INCLUDE,
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      }),
      // Writing in a conversation means having read it.
      this.prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId: authorId } },
        data: { lastReadAt: now },
      }),
      // A conversation removed from a list comes back with its next message.
      this.prisma.conversationMember.updateMany({
        where: { conversationId, hiddenAt: { not: null } },
        data: { hiddenAt: null },
      }),
    ]);

    await this.publish(membership, row);

    if (peer) {
      await this.pushIfAway(authorId, peer.userId, conversationId, row.id);
    }

    return row;
  }

  async edit(
    authorId: string,
    messageId: string,
    text: string,
    spoiler = false,
  ): Promise<MessageResponseDto> {
    const { message, membership } = await this.ownMessage(authorId, messageId);
    await this.conversations.ensureWritable(
      authorId,
      peerOf(membership, authorId),
    );

    const row = await this.prisma.message.update({
      where: { id: message.id },
      // Saved unchanged, it isn't "modifié".
      data: {
        text,
        spoiler,
        ...(message.text !== text || message.spoiler !== spoiler
          ? { editedAt: new Date() }
          : {}),
      },
      include: MESSAGE_INCLUDE,
    });
    await this.publish(membership, row);
    return this.cards.dtoFor(row, authorId);
  }

  /**
   * "Recommander": the work goes to each friend as a message of its own, in
   * their conversation together. Every recipient is checked before anything
   * is sent, so a refusal sends nothing.
   */
  async recommend(
    authorId: string,
    usernames: string[],
    text: string | null,
    work: WorkCard,
  ): Promise<number> {
    const conversations: ConversationResponseDto[] = [];

    for (const username of usernames) {
      conversations.push(await this.conversations.open(authorId, username));
    }

    for (const conversation of conversations) {
      await this.send(authorId, conversation.id, text, false, { work });
    }

    return conversations.length;
  }

  /** The cards found in a message's links, replacing the previous ones. */
  async replaceLinkedWorks(
    messageId: string,
    cards: WorkCard[],
  ): Promise<void> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { conversationId: true, deletedAt: true },
    });
    if (!message || message.deletedAt) return;

    const [removed] = await this.prisma.$transaction([
      this.prisma.messageEmbed.deleteMany({
        where: { messageId, position: { gt: 0 } },
      }),
      this.prisma.messageEmbed.createMany({
        data: cards.map((card, index) => ({
          ...card,
          messageId,
          position: index + 1,
        })),
      }),
    ]);

    if (removed.count > 0 || cards.length > 0) {
      await this.publishToMembers(message.conversationId, messageId);
    }
  }

  /** Leaves a tombstone, so whatever answers it keeps something to point at. */
  async remove(authorId: string, messageId: string): Promise<void> {
    const { message, membership } = await this.ownMessage(authorId, messageId);
    const row = await this.tombstone(message.id, false, this.prisma);
    await this.publish(membership, row);
  }

  /** Either member pins or unpins; both see it. */
  async pin(userId: string, messageId: string, pinned: boolean): Promise<void> {
    const { message, membership } = await this.memberMessage(userId, messageId);
    await this.conversations.ensureWritable(userId, peerOf(membership, userId));

    if (pinned && !message.pinnedAt) {
      const count = await this.prisma.message.count({
        where: {
          conversationId: message.conversationId,
          pinnedAt: { not: null },
          deletedAt: null,
        },
      });

      if (count >= PINNED_MESSAGES_MAX) {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.ChatPinLimit);
      }
    }

    await this.prisma.message.update({
      where: { id: message.id },
      data: { pinnedAt: pinned ? (message.pinnedAt ?? new Date()) : null },
    });
    await this.publishById(membership, message.id);
  }

  /** A /poll vote; voting again for the option already chosen takes it back. */
  async vote(
    userId: string,
    messageId: string,
    optionId: string,
  ): Promise<MessageResponseDto> {
    const { message, membership } = await this.memberMessage(userId, messageId);
    await this.conversations.ensureWritable(userId, peerOf(membership, userId));
    const poll = await this.prisma.messagePoll.findUnique({
      where: { messageId: message.id },
      select: {
        id: true,
        options: { select: { id: true } },
        votes: { where: { userId }, select: { optionId: true } },
      },
    });

    if (!poll?.options.some((option) => option.id === optionId)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatPollOptionNotFound,
      );
    }

    if (poll.votes[0]?.optionId === optionId) {
      await this.prisma.messagePollVote.delete({
        where: { pollId_userId: { pollId: poll.id, userId } },
      });
    } else {
      await this.prisma.messagePollVote.upsert({
        where: { pollId_userId: { pollId: poll.id, userId } },
        create: { pollId: poll.id, optionId, userId },
        update: { optionId, createdAt: new Date() },
      });
    }

    await this.publishById(membership, message.id);
    const row = await this.prisma.message.findUniqueOrThrow({
      where: { id: message.id },
      include: MESSAGE_INCLUDE,
    });
    return this.cards.dtoFor(row, userId);
  }

  /** What a /saga or /where card reads of its message, for a member. */
  async commandMessage(
    viewerId: string,
    messageId: string,
  ): Promise<CommandMessage> {
    const { message, membership } = await this.memberMessage(
      viewerId,
      messageId,
    );
    const row = await this.prisma.message.findUniqueOrThrow({
      where: { id: message.id },
      select: {
        id: true,
        command: {
          select: { sagaDomain: true, sagaKey: true, whereWork: true },
        },
        embeds: {
          where: { position: 0 },
          select: { targetType: true, targetId: true, href: true },
        },
      },
    });
    const first = row.embeds[0];
    return {
      id: row.id,
      sagaDomain: (row.command?.sagaDomain ?? null) as Domain | null,
      sagaKey: row.command?.sagaKey ?? null,
      whereWork: row.command?.whereWork ?? false,
      // A card whose work was deleted has nothing left to look up.
      work:
        first?.targetType && first.targetId
          ? {
              targetType: first.targetType,
              targetId: first.targetId,
              href: first.href,
            }
          : null,
      memberIds: membership.conversation.members.map((m) => m.userId),
    };
  }

  /** The conversation's pinned messages, last pinned first. */
  async pins(
    viewerId: string,
    conversationId: string,
  ): Promise<MessageResponseDto[]> {
    await this.conversations.membership(viewerId, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId, pinnedAt: { not: null }, deletedAt: null },
      orderBy: { pinnedAt: "desc" },
      take: PINNED_MESSAGES_MAX,
      include: MESSAGE_INCLUDE,
    });
    const cards = await this.cards.cardsFor(viewerId, rows);
    return rows.map((row) => toMessageDto(row, viewerId, cards));
  }

  /** Messages whose text holds the query, newest first. */
  async search(
    viewerId: string,
    conversationId: string,
    query: string,
  ): Promise<MessageResponseDto[]> {
    await this.conversations.membership(viewerId, conversationId);
    const needle = query.trim();
    if (needle.length < CHAT_SEARCH_MIN_LENGTH) return [];

    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
        text: { contains: needle, mode: "insensitive" },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: CHAT_SEARCH_LIMIT,
      include: MESSAGE_INCLUDE,
    });
    const cards = await this.cards.cardsFor(viewerId, rows);
    return rows.map((row) => toMessageDto(row, viewerId, cards));
  }

  /** Every work shared in the conversation, once each, last shared first. */
  async works(
    viewerId: string,
    conversationId: string,
  ): Promise<ConversationWorkResponseDto[]> {
    await this.conversations.membership(viewerId, conversationId);
    const embeds = await this.prisma.messageEmbed.findMany({
      where: { message: { conversationId, deletedAt: null } },
      orderBy: [{ message: { createdAt: "desc" } }, { position: "asc" }],
      take: 500,
      include: { message: { select: { authorId: true, createdAt: true } } },
    });

    const seen = new Set<string>();
    const latest = embeds.filter((embed) => {
      if (seen.has(embed.href)) return false;
      seen.add(embed.href);
      return true;
    });
    const owned = await this.cards.ownedWorks(viewerId, latest);

    return latest.map((embed) => ({
      kind: embed.kind as MessageWorkKind,
      title: embed.title,
      imageUrl: savedCoverUrl(embed),
      href: embed.href,
      year: embed.year,
      inLibrary: owned.has(`${embed.targetType}:${embed.targetId}`),
      removed: embed.targetId === null,
      messageId: embed.messageId,
      sharedAt: embed.message.createdAt.toISOString(),
      mine: embed.message.authorId === viewerId,
    }));
  }

  /** Unread again from this message on, as if it had just arrived. */
  async markUnreadFrom(userId: string, messageId: string): Promise<void> {
    const { message } = await this.memberMessage(userId, messageId);
    await this.prisma.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId: message.conversationId,
          userId,
        },
      },
      data: { lastReadAt: new Date(message.createdAt.getTime() - 1) },
    });
  }

  /**
   * "Transférer": a copy goes to each friend picked, in their conversation,
   * marked forwarded without saying whose it was. Every recipient is checked
   * before anything is sent.
   */
  async forward(
    userId: string,
    messageId: string,
    usernames: string[],
  ): Promise<number> {
    const { message } = await this.memberMessage(userId, messageId);
    const original = await this.prisma.message.findUniqueOrThrow({
      where: { id: message.id },
      include: {
        embeds: { orderBy: { position: "asc" } },
        poll: { select: { question: true } },
        command: true,
      },
    });

    const memberships: Membership[] = [];

    for (const username of usernames) {
      const conversation = await this.conversations.open(userId, username);

      if (conversation.id === message.conversationId) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.ChatForwardToOrigin,
        );
      }

      memberships.push(
        await this.conversations.membership(userId, conversation.id),
      );
    }

    for (const membership of memberships) {
      await this.deliver(userId, membership, {
        // A poll's votes belong to its conversation: its question goes on.
        text: original.text ?? original.poll?.question ?? null,
        spoiler: original.spoiler,
        forwarded: true,
        command: original.command && {
          reviewId: original.command.reviewId,
          listId: original.command.listId,
          sagaDomain: original.command.sagaDomain,
          sagaKey: original.command.sagaKey,
          pickDomain: original.command.pickDomain,
          pickShared: original.command.pickShared,
          pickCount: original.command.pickCount,
          whereWork: original.command.whereWork,
        },
        embeds: original.embeds.map((embed) => ({
          targetType: embed.targetType,
          targetId: embed.targetId,
          kind: embed.kind as MessageWorkKind,
          title: embed.title,
          imageUrl: embed.imageUrl,
          href: embed.href,
          year: embed.year,
          position: embed.position,
        })),
      });
    }

    return memberships.length;
  }

  /** One reaction per member and message: a second emote replaces the first. */
  async react(userId: string, messageId: string, emote: Emote): Promise<void> {
    const { message, membership } = await this.memberMessage(userId, messageId);
    await this.conversations.ensureWritable(userId, peerOf(membership, userId));

    await this.prisma.messageReaction.upsert({
      where: { messageId_userId: { messageId: message.id, userId } },
      update: { emote },
      create: { messageId: message.id, userId, emote },
    });
    await this.publishById(membership, message.id);
  }

  async unreact(userId: string, messageId: string): Promise<void> {
    const { message, membership } = await this.memberMessage(userId, messageId);
    await this.prisma.messageReaction.deleteMany({
      where: { messageId: message.id, userId },
    });
    await this.publishById(membership, message.id);
  }

  /**
   * Checks the reporter can see the message before ReportService files it:
   * a message is only reportable by the other member of its conversation.
   */
  async ensureReportable(reporterId: string, messageId: string): Promise<void> {
    await this.memberMessage(reporterId, messageId);
  }

  /**
   * Moderation takedown. Returns what the decision needs to quote, read
   * before the text is erased.
   */
  async adminRemove(
    messageId: string,
    tx: Prisma.TransactionClient,
  ): Promise<{
    authorId: string | null;
    text: string | null;
    conversationId: string;
  }> {
    const message = await tx.message.findUnique({ where: { id: messageId } });

    if (!message || message.deletedAt) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatMessageNotFound,
      );
    }

    await this.tombstone(messageId, true, tx);
    return {
      authorId: message.authorId,
      text: message.text,
      conversationId: message.conversationId,
    };
  }

  /** After the takedown's transaction committed: both members see the tombstone. */
  async publishAdminRemoval(
    conversationId: string,
    messageId: string,
  ): Promise<void> {
    await this.publishToMembers(conversationId, messageId);
  }

  private async publishToMembers(
    conversationId: string,
    messageId: string,
  ): Promise<void> {
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    const row = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: MESSAGE_INCLUDE,
    });
    if (!row) return;

    for (const { userId } of members) {
      await this.emitMessage(userId, row);
    }
  }

  /**
   * Account deletion, before the user row goes: their messages' text is
   * erased (it's theirs, and it can identify them even once unlinked), and
   * the conversations left with no member at all disappear afterwards.
   */
  async eraseAuthor(userId: string): Promise<void> {
    await this.prisma.messageEmbed.deleteMany({
      where: { message: { authorId: userId } },
    });
    await this.prisma.messagePoll.deleteMany({
      where: { message: { authorId: userId } },
    });
    await this.prisma.messageCommand.deleteMany({
      where: { message: { authorId: userId } },
    });
    await this.prisma.message.updateMany({
      where: { authorId: userId, deletedAt: null },
      data: {
        text: null,
        deletedAt: new Date(),
      },
    });
  }

  private async memberMessage(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        authorId: true,
        conversationId: true,
        deletedAt: true,
        pinnedAt: true,
        createdAt: true,
        text: true,
        spoiler: true,
      },
    });

    if (!message || message.deletedAt) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatMessageNotFound,
      );
    }

    const membership = await this.conversations.membership(
      userId,
      message.conversationId,
    );
    return { message, membership };
  }

  /**
   * A reply only quotes its own conversation. A deleted message still may be:
   * it can go while the answer is being written.
   */
  private async ensureQuotable(
    conversationId: string,
    messageId: string,
  ): Promise<void> {
    const quoted = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true },
    });

    if (!quoted) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatMessageNotFound,
      );
    }
  }

  private async ownMessage(userId: string, messageId: string) {
    const found = await this.memberMessage(userId, messageId);

    if (found.message.authorId !== userId) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ChatForbidden);
    }

    return found;
  }

  private async tombstone(
    messageId: string,
    byAdmin: boolean,
    db: Prisma.TransactionClient | PrismaService,
  ): Promise<MessageRow> {
    await db.messageReaction.deleteMany({ where: { messageId } });
    await db.messageEmbed.deleteMany({ where: { messageId } });
    await db.messagePoll.deleteMany({ where: { messageId } });
    await db.messageCommand.deleteMany({ where: { messageId } });
    return db.message.update({
      where: { id: messageId },
      data: {
        text: null,
        deletedAt: new Date(),
        deletedByAdmin: byAdmin,
        pinnedAt: null,
      },
      include: MESSAGE_INCLUDE,
    });
  }

  private async publishById(
    membership: Membership,
    messageId: string,
  ): Promise<void> {
    const row = await this.prisma.message.findUniqueOrThrow({
      where: { id: messageId },
      include: MESSAGE_INCLUDE,
    });
    await this.publish(membership, row);
  }

  /**
   * Each member gets the message as they see it (`mine`, `myReaction`, the
   * cards of the works they already track).
   */
  private async publish(
    membership: Membership,
    row: MessageRow,
  ): Promise<void> {
    for (const member of membership.conversation.members) {
      await this.emitMessage(member.userId, row);
    }
  }

  private async emitMessage(userId: string, row: MessageRow): Promise<void> {
    const event: ChatMessageEvent<MessageResponseDto> = {
      conversationId: row.conversationId,
      message: await this.cards.dtoFor(row, userId),
    };
    this.events.emitToUser(userId, RealtimeEvent.CHAT_MESSAGE, event);
  }

  /** A push only reaches someone who has the app open nowhere: otherwise the launcher's count says it. */
  private async pushIfAway(
    authorId: string,
    recipientId: string,
    conversationId: string,
    messageId: string,
  ): Promise<void> {
    if (await this.events.isOnline(recipientId)) return;

    const [recipient, author, member] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: recipientId },
        select: {
          locale: true,
          suspendedUntil: true,
          preferences: { select: { alertPrefs: true } },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: authorId },
        select: { displayName: true, avatarUpdatedAt: true },
      }),
      this.prisma.conversationMember.findUnique({
        where: {
          conversationId_userId: { conversationId, userId: recipientId },
        },
        select: { mutedAt: true },
      }),
    ]);

    if (
      !recipient ||
      !author ||
      member?.mutedAt ||
      isSuspended(recipient) ||
      !isAlertEnabled(
        readAlertPrefs(recipient.preferences?.alertPrefs ?? {}),
        "CHAT_MESSAGE",
        "push",
      )
    ) {
      return;
    }

    const copy = notificationCopy(recipient.locale);

    try {
      await this.push.sendToUser(recipientId, {
        title: author.displayName,
        body: copy.chatMessage,
        url: `/app?messages=${conversationId}`,
        tag: `chat:${conversationId}`,
        group: AlertGroup.ACTIVITY,
        conversationId,
        ...(author.avatarUpdatedAt && {
          image: avatarPath(authorId, author.avatarUpdatedAt),
          imageKind: "person" as const,
        }),
        actions: [
          {
            action: NotificationAction.CHAT_REPLY,
            label: copy.pushActions.reply,
            replyHint: copy.pushActions.replyHint,
            // The message announced: once the conversation is read past
            // it, the buttons stop working.
            target: { conversationId, messageId },
          },
          {
            action: NotificationAction.CHAT_READ,
            label: copy.pushActions.markRead,
            target: { conversationId, messageId },
          },
        ],
      });
    } catch (err) {
      // The message is saved: a push service failing mustn't fail sending it.
      this.logger.error(`Push failed for ${recipientId}`, err);
    }
  }
}
