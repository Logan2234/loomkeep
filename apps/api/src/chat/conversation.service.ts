import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type ChatReadEvent,
  type ConversationReadOnlyReason,
  type PagedResult,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import { FollowStatus, ProfileAccess } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { Prisma, Role } from "@prisma/client";
import { AppException } from "../common/app.exception";
import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { preferencesOf } from "../users/preferences.util";
import { userNameMatches } from "../users/user.queries";
import {
  type Membership,
  MEMBERSHIP_SELECT,
  MESSAGE_INCLUDE,
  PEER_SELECT,
  peerOf,
} from "./chat.queries";
import type { ConversationResponseDto } from "./dto/chat-response.dto";
import { MessageCardService } from "./message-card.service";
import { toMessageDto } from "./message.mapper";

export const CONVERSATION_PAGE_SIZE = 50;

type Viewer = {
  id: string;
  chatShowPresence: boolean;
  chatShowReadReceipts: boolean;
};

function showsReadReceipts(
  a: { chatShowReadReceipts: boolean },
  b: { chatShowReadReceipts: boolean },
): boolean {
  return a.chatShowReadReceipts && b.chatShowReadReceipts;
}

/**
 * Private conversations between friends. Two accounts can write to each other
 * only while they follow each other (both follows accepted) and neither
 * blocked the other; a conversation that loses that stays readable but
 * read-only, except for whoever got blocked, who no longer sees it at all.
 */
@Injectable()
export class ConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlockService,
    private readonly events: EventsGateway,
    private readonly cards: MessageCardService,
  ) {}

  /**
   * The viewer's conversations that have at least one message and that they
   * didn't remove from their list: pinned first, then most recent first.
   */
  async list(
    viewerId: string,
    page: ParsedPage,
  ): Promise<PagedResult<ConversationResponseDto>> {
    const viewer = await this.viewer(viewerId);
    const rows = (await this.prisma.conversationMember.findMany({
      where: {
        userId: viewerId,
        hiddenAt: null,
        conversation: { messages: { some: {} } },
      },
      orderBy: [
        { pinnedAt: { sort: "desc", nulls: "last" } },
        { conversation: { lastMessageAt: "desc" } },
      ],
      skip: page.skip,
      take: page.take + 1,
      select: MEMBERSHIP_SELECT,
    })) as Membership[];

    const { items, hasMore } = toPagedResult(rows, page.limit);
    const visible = await this.withoutBlockedViewer(viewerId, items);
    return {
      items: await this.toConversationDtos(viewer, visible),
      hasMore,
    };
  }

  async get(
    viewerId: string,
    conversationId: string,
  ): Promise<ConversationResponseDto> {
    const viewer = await this.viewer(viewerId);
    const membership = await this.membership(viewerId, conversationId);
    const [dto] = await this.toConversationDtos(viewer, [membership]);
    return dto;
  }

  /** Finds, or starts, the conversation with a friend. */
  async open(
    viewerId: string,
    username: string,
  ): Promise<ConversationResponseDto> {
    const peer = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });

    if (
      !peer ||
      peer.id === viewerId ||
      !(
        (await this.areFriends(viewerId, peer.id)) ||
        (await this.hasAdmin(viewerId))
      )
    ) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ChatNotFriends);
    }

    const pairKey = [viewerId, peer.id].sort().join(":");
    const conversation = await this.prisma.conversation.upsert({
      where: { pairKey },
      update: {},
      create: {
        pairKey,
        members: { create: [{ userId: viewerId }, { userId: peer.id }] },
      },
      select: { id: true },
    });

    return this.get(viewerId, conversation.id);
  }

  /**
   * Friends the viewer can start a conversation with, for "Nouveau message".
   * An admin who types a search is offered every account instead.
   */
  async friends(
    viewerId: string,
    query?: string,
  ): Promise<UserSummaryResponseDto[]> {
    const viewer = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { profileAccess: true, role: true },
    });
    const search = query?.trim();
    const searchesEveryone = viewer.role === Role.ADMIN && !!search;

    if (viewer.profileAccess === ProfileAccess.GHOST && !searchesEveryone) {
      return [];
    }

    const rows = await this.prisma.user.findMany({
      where: {
        ...(searchesEveryone
          ? { id: { not: viewerId } }
          : this.friendOf(viewerId)),
        ...(search ? { OR: userNameMatches(search) } : {}),
      },
      orderBy: { displayName: "asc" },
      take: CONVERSATION_PAGE_SIZE,
      select: PEER_SELECT,
    });

    if (searchesEveryone) return rows.map(toUserSummaryDto);

    const blocked = await this.blocks.blockedEitherWayIds(
      viewerId,
      rows.map((r) => r.id),
    );
    return rows.filter((r) => !blocked.has(r.id)).map(toUserSummaryDto);
  }

  /** The conversation's members, the viewer among them (who /pick draws for). */
  async memberIds(viewerId: string, conversationId: string): Promise<string[]> {
    const membership = await this.membership(viewerId, conversationId);
    return membership.conversation.members.map((m) => m.userId);
  }

  /** Whether `messageId` came after what `userId` last read of the conversation. */
  async isUnread(
    userId: string,
    conversationId: string,
    messageId: string,
  ): Promise<boolean> {
    const [member, message] = await Promise.all([
      this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
        select: { lastReadAt: true },
      }),
      this.prisma.message.findFirst({
        where: { id: messageId, conversationId },
        select: { createdAt: true },
      }),
    ]);
    return !!member && !!message && message.createdAt > member.lastReadAt;
  }

  async markRead(userId: string, conversationId: string): Promise<void> {
    const membership = await this.membership(userId, conversationId);
    const lastReadAt = new Date();
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt },
    });

    const event: ChatReadEvent = {
      conversationId,
      userId,
      lastReadAt: lastReadAt.toISOString(),
    };
    // The reader's other devices drop their unread count too.
    this.events.emitToUser(userId, RealtimeEvent.CHAT_READ, event);

    const peer = peerOf(membership, userId);
    const reader = membership.conversation.members.find(
      (m) => m.userId === userId,
    );

    if (
      peer &&
      reader &&
      showsReadReceipts(
        preferencesOf(reader.user.preferences),
        preferencesOf(peer.user.preferences),
      )
    ) {
      this.events.emitToUser(peer.userId, RealtimeEvent.CHAT_READ, event);
    }
  }

  async mute(
    userId: string,
    conversationId: string,
    muted: boolean,
  ): Promise<void> {
    await this.membership(userId, conversationId);
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { mutedAt: muted ? new Date() : null },
    });
  }

  async setPinned(
    userId: string,
    conversationId: string,
    pinned: boolean,
  ): Promise<void> {
    await this.membership(userId, conversationId);
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { pinnedAt: pinned ? new Date() : null },
    });
  }

  /**
   * Off the user's list, its history kept for both members: it comes back,
   * whole, with the next message. Read on the way out, so nothing it holds
   * still counts as unread; unpinned, so it comes back in its place.
   */
  async hide(userId: string, conversationId: string): Promise<void> {
    await this.membership(userId, conversationId);
    const now = new Date();
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { hiddenAt: now, pinnedAt: null },
    });
    await this.markRead(userId, conversationId);
  }

  /** Unread messages across the conversations the user didn't mute. */
  async unreadTotal(userId: string): Promise<number> {
    const counts = await this.unreadCounts(userId, true);
    return [...counts.values()].reduce((sum, n) => sum + n, 0);
  }

  async purgeEmptyConversations(): Promise<void> {
    await this.prisma.conversation.deleteMany({
      where: { members: { none: {} } },
    });
  }

  private async viewer(userId: string): Promise<Viewer> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, preferences: PEER_SELECT.preferences },
    });
    const prefs = preferencesOf(user.preferences);
    return {
      id: user.id,
      chatShowPresence: prefs.chatShowPresence,
      chatShowReadReceipts: prefs.chatShowReadReceipts,
    };
  }

  /** The viewer's membership, 404 when they aren't in it or were blocked by the other member. */
  async membership(
    userId: string,
    conversationId: string,
  ): Promise<Membership> {
    const membership = (await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: MEMBERSHIP_SELECT,
    })) as Membership | null;

    const peer = membership ? peerOf(membership, userId) : null;

    if (
      !membership ||
      (peer &&
        (await this.blocks.isBlocked(peer.userId, userId)) &&
        !(await this.hasAdmin(peer.userId, userId)))
    ) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatConversationNotFound,
      );
    }

    return membership;
  }

  async ensureWritable(
    userId: string,
    peer: Membership["conversation"]["members"][number] | null,
  ): Promise<void> {
    if (!peer || (await this.readOnlyReason(userId, peer.userId)) !== null) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ChatReadOnly);
    }
  }

  private async readOnlyReason(
    viewerId: string,
    peerId: string | null,
  ): Promise<ConversationReadOnlyReason | null> {
    if (!peerId) return "deleted";
    const blocked = await this.blocks.isBlocked(viewerId, peerId);
    if (!blocked && (await this.areFriends(viewerId, peerId))) return null;
    if (await this.hasAdmin(viewerId, peerId)) return null;
    return blocked ? "blocked" : "unfollowed";
  }

  /**
   * An admin can start a conversation with anyone, and once it exists both
   * members can write in it, whatever the follows and blocks between them.
   */
  private async hasAdmin(...userIds: string[]): Promise<boolean> {
    const admins = await this.prisma.user.count({
      where: { id: { in: userIds }, role: Role.ADMIN },
    });
    return admins > 0;
  }

  /**
   * Both follows accepted, and neither is a Figurant. Stricter than the
   * profile's notion of a friend, which lets a PRIVATE account count as one
   * from a single accepted follow: being written to asks more than being seen.
   */
  private async areFriends(a: string, b: string): Promise<boolean> {
    const notGhost = { profileAccess: { not: ProfileAccess.GHOST } };
    const follows = await this.prisma.follow.count({
      where: {
        status: FollowStatus.ACCEPTED,
        OR: [
          { followerId: a, followeeId: b },
          { followerId: b, followeeId: a },
        ],
        follower: notGhost,
        followee: notGhost,
      },
    });
    return follows === 2 && !(await this.blocks.isBlockedEitherWay(a, b));
  }

  /** Accounts `userId` follows and is followed back by, Figurants excluded. */
  private friendOf(userId: string): Prisma.UserWhereInput {
    return {
      profileAccess: { not: ProfileAccess.GHOST },
      followers: {
        some: { followerId: userId, status: FollowStatus.ACCEPTED },
      },
      following: {
        some: { followeeId: userId, status: FollowStatus.ACCEPTED },
      },
    };
  }

  private async withoutBlockedViewer(
    viewerId: string,
    memberships: Membership[],
  ): Promise<Membership[]> {
    const peerIds = memberships.flatMap((m) => {
      const peer = peerOf(m, viewerId);
      return peer ? [peer.userId] : [];
    });
    const blockedBy = await this.prisma.block.findMany({
      where: { blockerId: { in: peerIds }, blockedId: viewerId },
      select: { blockerId: true },
    });
    const hidden = new Set(blockedBy.map((b) => b.blockerId));

    if (hidden.size > 0) {
      const admins = await this.prisma.user.findMany({
        where: { id: { in: [viewerId, ...hidden] }, role: Role.ADMIN },
        select: { id: true },
      });
      if (admins.some((a) => a.id === viewerId)) hidden.clear();
      for (const admin of admins) hidden.delete(admin.id);
    }

    return memberships.filter((m) => {
      const peer = peerOf(m, viewerId);
      return !peer || !hidden.has(peer.userId);
    });
  }

  private async toConversationDtos(
    viewer: Viewer,
    memberships: Membership[],
  ): Promise<ConversationResponseDto[]> {
    if (memberships.length === 0) return [];
    const ids = memberships.map((m) => m.conversationId);
    // DISTINCT ON in SQL: Prisma's `distinct` would read every message of
    // every conversation and deduplicate in memory.
    const lastIds = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT ON ("conversationId") id
      FROM "Message"
      WHERE "conversationId" IN (${Prisma.join(ids)})
      ORDER BY "conversationId", "createdAt" DESC, id DESC
    `;
    const [unread, lastMessages] = await Promise.all([
      this.unreadCounts(viewer.id, false),
      this.prisma.message.findMany({
        where: { id: { in: lastIds.map((r) => r.id) } },
        include: MESSAGE_INCLUDE,
      }),
    ]);
    const lastByConversation = new Map(
      lastMessages.map((m) => [m.conversationId, m]),
    );
    const cards = await this.cards.cardsFor(viewer.id, lastMessages);

    return Promise.all(
      memberships.map(async (m): Promise<ConversationResponseDto> => {
        const peer = peerOf(m, viewer.id);
        const last = lastByConversation.get(m.conversationId);
        const presenceShared =
          !!peer &&
          viewer.chatShowPresence &&
          preferencesOf(peer.user.preferences).chatShowPresence;
        return {
          id: m.conversationId,
          peer: peer
            ? {
                ...toUserSummaryDto(peer.user),
                isAdmin: peer.user.role === Role.ADMIN,
              }
            : null,
          readOnly: await this.readOnlyReason(viewer.id, peer?.userId ?? null),
          peerOnline: presenceShared
            ? await this.events.isOnline(peer.userId)
            : null,
          peerLastReadAt:
            peer &&
            showsReadReceipts(viewer, preferencesOf(peer.user.preferences))
              ? peer.lastReadAt.toISOString()
              : null,
          lastMessage: last ? toMessageDto(last, viewer.id, cards) : null,
          unread: unread.get(m.conversationId) ?? 0,
          lastReadAt: m.lastReadAt.toISOString(),
          muted: m.mutedAt !== null,
          pinned: m.pinnedAt !== null,
          lastMessageAt: m.conversation.lastMessageAt.toISOString(),
        };
      }),
    );
  }

  /** Per conversation: the other member's messages sent after the user last read. */
  private async unreadCounts(
    userId: string,
    skipMuted: boolean,
  ): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<
      { conversationId: string; count: bigint }[]
    >`
      SELECT m."conversationId", COUNT(*) AS count
      FROM "Message" m
      JOIN "ConversationMember" cm
        ON cm."conversationId" = m."conversationId" AND cm."userId" = ${userId}
      WHERE m."authorId" IS DISTINCT FROM ${userId}
        AND m."deletedAt" IS NULL
        AND m."createdAt" > cm."lastReadAt"
        AND (${!skipMuted} OR cm."mutedAt" IS NULL)
      GROUP BY m."conversationId"
    `;
    return new Map(rows.map((r) => [r.conversationId, Number(r.count)]));
  }
}
