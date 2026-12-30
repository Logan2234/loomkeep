import { Prisma } from "@prisma/client";
import { USER_SUMMARY_SELECT } from "../users/user.queries";

export const PEER_SELECT = {
  ...USER_SUMMARY_SELECT,
  role: true,
  preferences: {
    select: { chatShowPresence: true, chatShowReadReceipts: true },
  },
} satisfies Prisma.UserSelect;

type Peer = Prisma.UserGetPayload<{ select: typeof PEER_SELECT }>;

export const MESSAGE_INCLUDE = {
  reactions: { select: { userId: true, emote: true } },
  embeds: {
    orderBy: { position: "asc" },
    select: {
      targetType: true,
      targetId: true,
      kind: true,
      title: true,
      imageUrl: true,
      href: true,
      year: true,
    },
  },
  poll: {
    select: {
      question: true,
      options: {
        orderBy: { position: "asc" },
        select: { id: true, text: true, href: true, imageUrl: true },
      },
      votes: {
        orderBy: { createdAt: "asc" },
        select: {
          optionId: true,
          userId: true,
          user: { select: USER_SUMMARY_SELECT },
        },
      },
    },
  },
  command: {
    select: {
      reviewId: true,
      listId: true,
      sagaDomain: true,
      sagaKey: true,
      pickDomain: true,
      pickShared: true,
      pickCount: true,
      whereWork: true,
    },
  },
  replyTo: {
    select: {
      id: true,
      authorId: true,
      text: true,
      spoiler: true,
      deletedAt: true,
      // The card it opens on, whether attached or found in its text.
      embeds: {
        orderBy: { position: "asc" },
        take: 1,
        select: { title: true, imageUrl: true, href: true },
      },
      poll: { select: { question: true } },
      command: { select: { reviewId: true, listId: true, sagaKey: true } },
    },
  },
} satisfies Prisma.MessageInclude;

export type MessageRow = Prisma.MessageGetPayload<{
  include: typeof MESSAGE_INCLUDE;
}>;

export type Membership = {
  conversationId: string;
  lastReadAt: Date;
  mutedAt: Date | null;
  pinnedAt: Date | null;
  conversation: {
    id: string;
    lastMessageAt: Date;
    members: { userId: string; lastReadAt: Date; user: Peer }[];
  };
};

export const MEMBERSHIP_SELECT = {
  conversationId: true,
  lastReadAt: true,
  mutedAt: true,
  pinnedAt: true,
  conversation: {
    select: {
      id: true,
      lastMessageAt: true,
      members: {
        select: {
          userId: true,
          lastReadAt: true,
          user: { select: PEER_SELECT },
        },
      },
    },
  },
} satisfies Prisma.ConversationMemberSelect;

export function peerOf(
  membership: Membership,
  viewerId: string,
): Membership["conversation"]["members"][number] | null {
  return (
    membership.conversation.members.find((m) => m.userId !== viewerId) ?? null
  );
}
