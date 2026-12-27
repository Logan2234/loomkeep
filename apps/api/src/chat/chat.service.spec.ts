import { ErrorCode } from "@loomkeep/shared/catalog";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import { type Mock, vi } from "vitest";
import { AppException } from "../common/app.exception";
import { parsePageQuery } from "../common/pagination.util";
import type { EventsGateway } from "../events/events.gateway";
import { ListCardService } from "../lists/list-card.service";
import { notificationCopy } from "../notifications/notification-copy";
import type { PushService } from "../notifications/push.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { ReviewService } from "../reviews/review.service";
import type { BlockService } from "../social/block.service";
import type { WorkCard } from "./chat-work.service";
import { ChatService } from "./chat.service";
import { ConversationService } from "./conversation.service";
import { MessageCardService } from "./message-card.service";

const ME = "me";
const LEA = "lea";
// Follows ME, but ME doesn't follow back.
const ZOE = "zoe";

function peer(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    username: id,
    displayName: id === LEA ? "Léa" : "Moi",
    profileAccess: "PUBLIC",
    avatarUpdatedAt: null,
    preferences: {
      chatShowPresence: true,
      chatShowReadReceipts: true,
      ...over,
    },
  };
}

function membership(
  over: { lea?: Record<string, unknown>; me?: Record<string, unknown> } = {},
) {
  return {
    conversationId: "cv1",
    lastReadAt: new Date("2026-10-06T20:00:00Z"),
    mutedAt: null,
    pinnedAt: null,
    conversation: {
      id: "cv1",
      lastMessageAt: new Date("2026-10-06T21:00:00Z"),
      members: [
        {
          userId: ME,
          lastReadAt: new Date("2026-10-06T20:00:00Z"),
          user: peer(ME, over.me),
        },
        {
          userId: LEA,
          lastReadAt: new Date("2026-10-06T21:43:00Z"),
          user: peer(LEA, over.lea),
        },
      ],
    },
  };
}

function messageRow(over: Record<string, unknown> = {}) {
  return {
    id: "m1",
    conversationId: "cv1",
    authorId: ME,
    text: "Je suis **K.O.**",
    spoiler: false,
    editedAt: null,
    deletedAt: null,
    deletedByAdmin: false,
    createdAt: new Date("2026-10-06T21:34:00Z"),
    updatedAt: new Date("2026-10-06T21:34:00Z"),
    reactions: [],
    embeds: [],
    pinnedAt: null,
    forwarded: false,
    command: null,
    replyTo: null,
    ...over,
  };
}

// The card as a viewer gets it: no target, and whether they track the work.
const SEVERANCE_SEEN = {
  kind: "SERIES",
  title: "Severance",
  imageUrl: "https://image.tmdb.org/t/p/w342/severance.jpg",
  href: "/app/media/series/95396",
  year: 2022,
} as const;

const SEVERANCE: WorkCard = {
  targetType: "MEDIA",
  targetId: "media-1",
  ...SEVERANCE_SEEN,
};

function setup(
  opts: {
    friends?: boolean;
    blockedByPeer?: boolean;
    online?: boolean;
    /** Whether ME is an admin. */
    admin?: boolean;
    /** Whether LEA is an admin. */
    peerAdmin?: boolean;
  } = {},
) {
  const {
    friends = true,
    blockedByPeer = false,
    online = false,
    admin = false,
    peerAdmin = false,
  } = opts;
  const prisma = {
    user: {
      findUnique: vi
        .fn()
        .mockImplementation(({ where }: { where: Record<string, string> }) => {
          if (where.username === LEA) return { id: LEA };
          if (where.username === ZOE) return { id: ZOE };

          if (where.id === LEA) {
            return {
              locale: "fr",
              alertPrefs: {},
              suspendedUntil: null,
              displayName: "Léa",
            };
          }

          return {
            displayName: "Moi",
            locale: "fr",
            preferences: { alertPrefs: {} },
            suspendedUntil: null,
          };
        }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: ME,
        preferences: { chatShowPresence: true, chatShowReadReceipts: true },
        profileAccess: "PUBLIC",
        role: admin ? "ADMIN" : "USER",
      }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi
        .fn()
        .mockImplementation(
          ({ where }: { where: { id: { in: string[] } } }) =>
            where.id.in.filter(
              (id) => (admin && id === ME) || (peerAdmin && id === LEA),
            ).length,
        ),
    },
    follow: {
      count: vi
        .fn()
        .mockImplementation(
          ({ where }: { where: { OR: { followeeId: string }[] } }) =>
            friends && where.OR[0].followeeId !== ZOE ? 2 : 1,
        ),
    },
    conversation: {
      upsert: vi.fn().mockResolvedValue({ id: "cv1" }),
      update: vi.fn(),
    },
    conversationMember: {
      findUnique: vi
        .fn()
        .mockImplementation(
          ({ select }: { select: Record<string, unknown> }) =>
            select.mutedAt && !select.conversation
              ? { mutedAt: null }
              : membership(),
        ),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    message: {
      create: vi.fn().mockResolvedValue(messageRow()),
      findUnique: vi.fn().mockResolvedValue({
        id: "m1",
        authorId: LEA,
        conversationId: "cv1",
        deletedAt: null,
        pinnedAt: null,
        createdAt: new Date("2026-10-06T21:34:00Z"),
      }),
      findUniqueOrThrow: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue(messageRow()),
    },
    review: { findFirst: vi.fn().mockResolvedValue({ id: "r1" }) },
    messagePoll: {
      findUnique: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    messagePollVote: { upsert: vi.fn(), delete: vi.fn() },
    messageReaction: { deleteMany: vi.fn() },
    messageCommand: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    messageEmbed: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn(),
    },
    block: { findMany: vi.fn().mockResolvedValue([]) },
    mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
    bookEntry: { findMany: vi.fn().mockResolvedValue([]) },
    musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  } as unknown as PrismaService;

  const blocks = {
    isBlocked: vi
      .fn()
      .mockImplementation(
        (blocker: string) => blockedByPeer && blocker === LEA,
      ),
    isBlockedEitherWay: vi.fn().mockResolvedValue(false),
    blockedEitherWayIds: vi.fn().mockResolvedValue(new Set()),
  } as unknown as BlockService;
  const events = {
    emitToUser: vi.fn(),
    isOnline: vi.fn().mockResolvedValue(online),
  } as unknown as EventsGateway;
  const push = { sendToUser: vi.fn() } as unknown as PushService;
  const reviews = {
    senderRatings: vi.fn().mockResolvedValue(new Map()),
    messageCards: vi.fn().mockResolvedValue(new Map()),
  } as unknown as ReviewService;
  const lists = {
    messageCards: vi.fn().mockResolvedValue(new Map()),
  } as unknown as ListCardService;

  const cards = new MessageCardService(prisma, reviews, lists);
  const conversations = new ConversationService(prisma, blocks, events, cards);

  return {
    service: new ChatService(prisma, events, push, conversations, cards),
    conversations,
    prisma,
    events,
    push,
    reviews,
    lists,
  };
}

// The message forwarded comes from cv0; every conversation opened is cv1.
function fromAnotherConversation(prisma: PrismaService) {
  (prisma.message.findUnique as Mock).mockResolvedValue({
    id: "m1",
    authorId: LEA,
    conversationId: "cv0",
    deletedAt: null,
    pinnedAt: null,
    createdAt: new Date("2026-10-06T21:34:00Z"),
  });
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(AppException);
  await promise.catch((error: AppException) => {
    expect(error.code).toBe(code);
  });
}

describe("ChatService", () => {
  // What spends a chat push's buttons (audit 2026-11-17, SEC-14).
  describe("isUnread", () => {
    function unread(lastReadAt: string, sentAt: string | null) {
      const { conversations, prisma } = setup();
      (prisma.conversationMember.findUnique as Mock).mockResolvedValueOnce({
        lastReadAt: new Date(lastReadAt),
      });
      (prisma.message as unknown as { findFirst: Mock }).findFirst = vi
        .fn()
        .mockResolvedValue(sentAt ? { createdAt: new Date(sentAt) } : null);
      return conversations.isUnread(ME, "cv1", "m1");
    }

    it("is true for a message sent after the last read", async () => {
      await expect(
        unread("2026-10-06T20:00:00Z", "2026-10-06T21:00:00Z"),
      ).resolves.toBe(true);
    });

    it("is false once the conversation was read past it", async () => {
      await expect(
        unread("2026-10-06T22:00:00Z", "2026-10-06T21:00:00Z"),
      ).resolves.toBe(false);
    });

    it("is false for a message not in that conversation", async () => {
      await expect(unread("2026-10-06T20:00:00Z", null)).resolves.toBe(false);
    });
  });

  describe("open", () => {
    it("starts one conversation per pair of friends, keyed by both sorted ids", async () => {
      const { conversations, prisma } = setup();

      await conversations.open(ME, LEA);

      expect(prisma.conversation.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { pairKey: "lea:me" } }),
      );
    });

    it("finds the friend whatever the case of the username", async () => {
      const { conversations, prisma } = setup();

      await conversations.open(ME, "Lea");

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { username: "lea" } }),
      );
    });

    // A PRIVATE account that accepted a follow counts as a friend on its
    // profile, but writing to someone asks for both follows.
    it("refuses an account that doesn't follow back", async () => {
      const { conversations, prisma } = setup({ friends: false });

      await expectCode(conversations.open(ME, LEA), ErrorCode.ChatNotFriends);
      expect(prisma.conversation.upsert).not.toHaveBeenCalled();
    });
  });

  describe("an admin on either side", () => {
    it("opens a conversation with someone who isn't a friend", async () => {
      const { conversations, prisma } = setup({ friends: false, admin: true });

      await conversations.open(ME, LEA);

      expect(prisma.conversation.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { pairKey: "lea:me" } }),
      );
    });

    it("opens it even when the other user blocked them", async () => {
      const { conversations, prisma } = setup({
        friends: false,
        blockedByPeer: true,
        admin: true,
      });

      await conversations.open(ME, LEA);

      expect(prisma.conversation.upsert).toHaveBeenCalled();
    });

    it("keeps the conversation writable although they aren't friends", async () => {
      const { service, prisma } = setup({ friends: false, admin: true });

      await service.send(ME, "cv1", "Bonjour");

      expect(prisma.message.create).toHaveBeenCalled();
    });

    it("lets the conversation be read through a block", async () => {
      const { conversations } = setup({ blockedByPeer: true, admin: true });

      const conversation = await conversations.get(ME, "cv1");

      expect(conversation.id).toBe("cv1");
    });

    it("searches every account, not just friends", async () => {
      const { conversations, prisma } = setup({ friends: false, admin: true });

      await conversations.friends(ME, "lea");

      const { where } = (prisma.user.findMany as Mock).mock.calls[0][0];
      expect(where).not.toHaveProperty("followers");
      expect(where).toMatchObject({ id: { not: ME } });
    });

    it("still lists friends only when nothing is searched", async () => {
      const { conversations, prisma } = setup({ admin: true });

      await conversations.friends(ME);

      const { where } = (prisma.user.findMany as Mock).mock.calls[0][0];
      expect(where).toHaveProperty("followers");
    });
  });

  describe("a regular user", () => {
    it("can't start a conversation with an admin who isn't a friend", async () => {
      const { conversations, prisma } = setup({
        friends: false,
        peerAdmin: true,
      });

      await expectCode(conversations.open(ME, LEA), ErrorCode.ChatNotFriends);
      expect(prisma.conversation.upsert).not.toHaveBeenCalled();
    });

    it("can answer an admin who isn't a friend", async () => {
      const { service, prisma } = setup({ friends: false, peerAdmin: true });

      await service.send(ME, "cv1", "Merci");

      expect(prisma.message.create).toHaveBeenCalled();
    });

    it("searches friends only", async () => {
      const { conversations, prisma } = setup();

      await conversations.friends(ME, "lea");

      const { where } = (prisma.user.findMany as Mock).mock.calls[0][0];
      expect(where).toHaveProperty("followers");
    });

    it("can't write once the other user stopped being a friend", async () => {
      const { service } = setup({ friends: false });

      await expectCode(
        service.send(ME, "cv1", "Bonjour"),
        ErrorCode.ChatReadOnly,
      );
    });
  });

  describe("the conversation list", () => {
    it("leaves out conversations removed from it, pinned ones first", async () => {
      const { conversations, prisma } = setup();
      (prisma.conversationMember.findMany as Mock).mockResolvedValue([
        { ...membership(), pinnedAt: new Date("2026-10-07T08:00:00Z") },
      ]);

      const { items } = await conversations.list(
        ME,
        parsePageQuery(undefined, undefined, 40),
      );

      expect(prisma.conversationMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: ME, hiddenAt: null }),
          orderBy: [
            { pinnedAt: { sort: "desc", nulls: "last" } },
            { conversation: { lastMessageAt: "desc" } },
          ],
        }),
      );
      expect(items[0].pinned).toBe(true);
    });

    it("pins and unpins for the viewer only", async () => {
      const { conversations, prisma } = setup();

      await conversations.setPinned(ME, "cv1", true);
      await conversations.setPinned(ME, "cv1", false);

      const calls = (prisma.conversationMember.update as Mock).mock.calls;
      expect(calls.map(([arg]) => arg)).toEqual([
        {
          where: {
            conversationId_userId: { conversationId: "cv1", userId: ME },
          },
          data: { pinnedAt: expect.any(Date) },
        },
        {
          where: {
            conversationId_userId: { conversationId: "cv1", userId: ME },
          },
          data: { pinnedAt: null },
        },
      ]);
    });

    it("removes a conversation from the viewer's list, read and unpinned", async () => {
      const { conversations, prisma } = setup();

      await conversations.hide(ME, "cv1");

      const update = prisma.conversationMember.update as Mock;
      expect(update).toHaveBeenCalledWith({
        where: { conversationId_userId: { conversationId: "cv1", userId: ME } },
        data: { hiddenAt: expect.any(Date), pinnedAt: null },
      });
      expect(update).toHaveBeenCalledWith({
        where: { conversationId_userId: { conversationId: "cv1", userId: ME } },
        data: { lastReadAt: expect.any(Date) },
      });
      // Nothing is deleted: the history stays for both members.
      expect(prisma.message.update).not.toHaveBeenCalled();
    });

    it("brings a removed conversation back with the next message", async () => {
      const { service, prisma } = setup();

      await service.send(LEA, "cv1", "Tu as vu la fin ?");

      expect(prisma.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: "cv1", hiddenAt: { not: null } },
        data: { hiddenAt: null },
      });
    });

    it("refuses a conversation the viewer isn't in", async () => {
      const { conversations, prisma } = setup();
      (prisma.conversationMember.findUnique as Mock).mockResolvedValue(null);

      await expectCode(
        conversations.hide(ME, "cv9"),
        ErrorCode.ChatConversationNotFound,
      );
      await expectCode(
        conversations.setPinned(ME, "cv9", true),
        ErrorCode.ChatConversationNotFound,
      );
      expect(prisma.conversationMember.update).not.toHaveBeenCalled();
    });
  });

  describe("send", () => {
    it("hands each member their own copy of the new message", async () => {
      const { service, events } = setup({ online: true });

      await service.send(ME, "cv1", "Je suis **K.O.**");

      const emit = events.emitToUser as Mock;
      const toMe = emit.mock.calls.find(([user]) => user === ME);
      const toLea = emit.mock.calls.find(([user]) => user === LEA);
      expect(toMe?.[1]).toBe(RealtimeEvent.CHAT_MESSAGE);
      expect(toMe?.[2].message.mine).toBe(true);
      expect(toLea?.[2].message.mine).toBe(false);
    });

    it("marks the conversation read for its author", async () => {
      const { service, prisma } = setup();

      await service.send(ME, "cv1", "Salut");

      expect(prisma.conversationMember.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            conversationId_userId: { conversationId: "cv1", userId: ME },
          },
        }),
      );
    });

    it("refuses once the two no longer follow each other", async () => {
      const { service, prisma } = setup({ friends: false });

      await expectCode(
        service.send(ME, "cv1", "Salut"),
        ErrorCode.ChatReadOnly,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("pushes, without the text, only to a recipient who has the app open nowhere", async () => {
      const away = setup({ online: false });
      await away.service.send(ME, "cv1", "Un secret");

      expect(away.push.sendToUser).toHaveBeenCalledWith(LEA, {
        title: "Moi",
        body: notificationCopy("fr").chatMessage,
        url: "/app?messages=cv1",
        tag: "chat:cv1",
        group: "activity",
        conversationId: "cv1",
        // On the Android app: reply or mark read from the notification.
        actions: [
          expect.objectContaining({
            action: "chat.reply",
            target: { conversationId: "cv1", messageId: "m1" },
          }),
          expect.objectContaining({
            action: "chat.read",
            target: { conversationId: "cv1", messageId: "m1" },
          }),
        ],
      });

      const here = setup({ online: true });
      await here.service.send(ME, "cv1", "Salut");
      expect(here.push.sendToUser).not.toHaveBeenCalled();
    });
  });

  describe("replies", () => {
    const quoted = {
      id: "m0",
      authorId: LEA,
      text: "Qui est Adam ?",
      spoiler: false,
      deletedAt: null,
      embeds: [],
      poll: null,
      command: null,
    };

    function replying(over: Record<string, unknown> = {}) {
      const built = setup();
      (built.prisma.message as unknown as { findFirst: Mock }).findFirst = vi
        .fn()
        .mockResolvedValue({ id: "m0" });
      (built.prisma.message.create as Mock).mockResolvedValue(
        messageRow({ replyTo: { ...quoted, ...over } }),
      );
      return built;
    }

    it("stores what it answers and quotes it as it reads now", async () => {
      const { service, prisma } = replying();

      const message = await service.send(ME, "cv1", "Jonas", false, {
        replyToId: "m0",
      });

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ replyToId: "m0" }),
        }),
      );
      expect(message.replyTo).toEqual({
        id: "m0",
        mine: false,
        deleted: false,
        spoiler: false,
        text: "Qui est Adam ?",
        attachment: null,
        title: null,
        imageUrl: null,
      });
    });

    it("quotes nothing of a spoiler", async () => {
      const { service } = replying({ spoiler: true, embeds: [SEVERANCE_SEEN] });

      const message = await service.send(ME, "cv1", "Quoi ?!", false, {
        replyToId: "m0",
      });

      expect(message.replyTo).toMatchObject({
        spoiler: true,
        text: null,
        attachment: null,
        title: null,
        imageUrl: null,
      });
    });

    it("says a quoted message was deleted", async () => {
      const { service } = replying({ text: null, deletedAt: new Date() });

      const message = await service.send(ME, "cv1", "Trop tard", false, {
        replyToId: "m0",
      });

      expect(message.replyTo).toMatchObject({ deleted: true, text: null });
    });

    it("names the card of a message without text", async () => {
      const { service } = replying({ text: null, embeds: [SEVERANCE_SEEN] });

      const message = await service.send(ME, "cv1", "Vu !", false, {
        replyToId: "m0",
      });

      expect(message.replyTo).toMatchObject({
        attachment: "work",
        title: "Severance",
        imageUrl: SEVERANCE_SEEN.imageUrl,
      });
    });

    it("refuses a message of another conversation", async () => {
      const { service, prisma } = replying();
      (prisma.message as unknown as { findFirst: Mock }).findFirst = vi
        .fn()
        .mockResolvedValue(null);

      await expectCode(
        service.send(ME, "cv1", "Coucou", false, { replyToId: "elsewhere" }),
        ErrorCode.ChatMessageNotFound,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });
  });

  describe("work cards", () => {
    it("stores the attached work as the message's first card", async () => {
      const { service, prisma } = setup();
      (prisma.message.create as Mock).mockResolvedValue(
        messageRow({ text: null, embeds: [SEVERANCE] }),
      );

      const message = await service.send(ME, "cv1", null, false, {
        work: SEVERANCE,
      });

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            text: null,
            embeds: { create: [{ ...SEVERANCE, position: 0 }] },
          }),
        }),
      );
      expect(message.works).toEqual([
        {
          ...SEVERANCE_SEEN,
          inLibrary: false,
          removed: false,
          senderRating: null,
        },
      ]);
    });

    it("recommends to each friend in their own conversation", async () => {
      const { service, prisma } = setup();

      const sent = await service.recommend(ME, [LEA], "À voir", SEVERANCE);

      expect(sent).toBe(1);
      expect(prisma.message.create).toHaveBeenCalledTimes(1);
    });

    // Checked before sending: one refusal mustn't leave the others half-sent.
    it("sends nothing when one recipient isn't a friend", async () => {
      const { service, prisma } = setup();

      await expectCode(
        service.recommend(ME, [LEA, ZOE], null, SEVERANCE),
        ErrorCode.ChatNotFriends,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("replaces the link cards, keeping the attached one", async () => {
      const { service, prisma, events } = setup();
      (prisma.conversationMember.findMany as Mock).mockResolvedValue([
        { userId: ME },
        { userId: LEA },
      ]);
      (prisma.message.findUnique as Mock).mockResolvedValue(messageRow());

      await service.replaceLinkedWorks("m1", [SEVERANCE]);

      expect(prisma.messageEmbed.deleteMany).toHaveBeenCalledWith({
        where: { messageId: "m1", position: { gt: 0 } },
      });
      expect(prisma.messageEmbed.createMany).toHaveBeenCalledWith({
        data: [{ ...SEVERANCE, messageId: "m1", position: 1 }],
      });
      expect(events.emitToUser).toHaveBeenCalledTimes(2);
    });

    it("keeps a deleted message's cards out of sight", async () => {
      const { service, prisma } = setup();
      (prisma.message.findMany as Mock).mockResolvedValue([
        messageRow({ deletedAt: new Date(), embeds: [SEVERANCE] }),
      ]);

      const page = await service.messages(
        ME,
        "cv1",
        parsePageQuery(undefined, undefined, 40),
      );

      expect(page.items[0].works).toEqual([]);
    });
  });

  describe("review and list cards", () => {
    const REVIEW = {
      id: "r1",
      rating: 8.5,
      text: "Plus lente, plus ambitieuse.",
      spoiler: false,
      target: {
        title: "Severance",
        imageUrl: null,
        href: "/app/media/series/95396",
      },
    };
    const LIST = {
      id: "l1",
      title: "Octobre qui fait peur",
      kind: "RANKED",
      visibility: "FRIENDS",
      itemCount: 13,
      works: [],
      ownerName: "Moi",
      mine: true,
      updatedAt: "2026-10-08T10:00:00.000Z",
    };

    it("attaches only one of the author's own reviews", async () => {
      const { service, prisma } = setup();
      (prisma.review.findFirst as Mock).mockResolvedValue(null);

      await expectCode(
        service.send(ME, "cv1", null, false, { reviewId: "r-of-lea" }),
        ErrorCode.ChatReviewNotFound,
      );
      expect(prisma.review.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "r-of-lea", userId: ME } }),
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("shows the review as it is now", async () => {
      const { service, prisma, reviews } = setup();
      (prisma.message.create as Mock).mockResolvedValue(
        messageRow({ text: null, command: { reviewId: "r1" } }),
      );
      (reviews.messageCards as Mock).mockResolvedValue(
        new Map([["r1", REVIEW]]),
      );

      const message = await service.send(ME, "cv1", null, false, {
        reviewId: "r1",
      });

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            command: { create: expect.objectContaining({ reviewId: "r1" }) },
          }),
        }),
      );
      expect(message.review).toEqual(REVIEW);
      expect(message.gone).toBeNull();
    });

    // Who sent it decides whether the review's audience applies.
    it("checks a review card against the viewer reading it", async () => {
      const { service, prisma, reviews } = setup();
      (prisma.message.findMany as Mock).mockResolvedValue([
        messageRow({
          authorId: LEA,
          text: null,
          command: { reviewId: "r1" },
        }),
      ]);

      await service.messages(
        ME,
        "cv1",
        parsePageQuery(undefined, undefined, 40),
      );

      expect(reviews.messageCards).toHaveBeenCalledWith(ME, [
        { reviewId: "r1", senderId: LEA },
      ]);
    });

    it("stores no command row for a plain message", async () => {
      const { service, prisma } = setup();

      await service.send(ME, "cv1", "Salut");

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ command: undefined }),
        }),
      );
    });

    // A FRIENDS list shows to Léa, a PRIVATE one wouldn't: it'd be a dead card.
    it("attaches a list only when both members may open it", async () => {
      const { service, prisma, lists } = setup();
      (lists.messageCards as Mock).mockImplementation(async (viewerId) =>
        viewerId === ME ? new Map([["l1", LIST]]) : new Map(),
      );

      await expectCode(
        service.send(ME, "cv1", null, false, { listId: "l1" }),
        ErrorCode.ChatListNotShareable,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("says what a message carried once its list is out of sight", async () => {
      const { service, prisma } = setup();
      (prisma.message.findMany as Mock).mockResolvedValue([
        messageRow({ text: null, command: { listId: "l1" } }),
        messageRow({ id: "m2", text: null, command: { reviewId: "r1" } }),
      ]);

      const page = await service.messages(
        ME,
        "cv1",
        parsePageQuery(undefined, undefined, 40),
      );

      expect(page.items.map((m) => [m.list, m.review, m.gone])).toEqual([
        [null, null, "list"],
        [null, null, "review"],
      ]);
    });
  });

  describe("/poll", () => {
    const POLL = {
      question: "On regarde quoi ?",
      options: [
        { id: "o1", text: "Severance", href: SEVERANCE.href, imageUrl: null },
        { id: "o2", text: "Un vieux Pixar", href: null, imageUrl: null },
      ],
      votes: [
        { optionId: "o1", userId: LEA, user: peer(LEA) },
        { optionId: "o2", userId: ME, user: peer(ME) },
      ],
    };

    it("sends the question as a poll, a work option as its card", async () => {
      const { service, prisma } = setup();

      await service.send(ME, "cv1", null, false, {
        poll: {
          question: "On regarde quoi ?",
          options: [
            { text: "", work: SEVERANCE },
            { text: "Un vieux Pixar", work: null },
          ],
        },
      });

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            text: null,
            poll: {
              create: {
                question: "On regarde quoi ?",
                options: {
                  create: [
                    {
                      position: 0,
                      text: "Severance",
                      href: SEVERANCE.href,
                      imageUrl: SEVERANCE.imageUrl,
                    },
                    {
                      position: 1,
                      text: "Un vieux Pixar",
                      href: undefined,
                      imageUrl: undefined,
                    },
                  ],
                },
              },
            },
          }),
        }),
      );
    });

    it("shows who voted what, and the viewer's own vote", async () => {
      const { service, prisma } = setup();
      (prisma.message.findMany as Mock).mockResolvedValue([
        messageRow({ text: null, poll: POLL }),
      ]);

      const [message] = (
        await service.messages(
          ME,
          "cv1",
          parsePageQuery(undefined, undefined, 40),
        )
      ).items;

      expect(message.poll?.myVote).toBe("o2");
      expect(
        message.poll?.options.map((o) => o.voters.map((v) => v.username)),
      ).toEqual([[LEA], [ME]]);
    });

    it("takes a vote back when the same option is voted again", async () => {
      const { service, prisma } = setup();
      (prisma.messagePoll.findUnique as Mock).mockResolvedValue({
        id: "poll1",
        options: [{ id: "o1" }, { id: "o2" }],
        votes: [{ optionId: "o1" }],
      });
      (prisma.message.findUniqueOrThrow as Mock).mockResolvedValue(
        messageRow({ poll: POLL }),
      );

      await service.vote(ME, "m1", "o1");
      expect(prisma.messagePollVote.delete).toHaveBeenCalled();
      expect(prisma.messagePollVote.upsert).not.toHaveBeenCalled();

      await service.vote(ME, "m1", "o2");
      expect(prisma.messagePollVote.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { pollId: "poll1", optionId: "o2", userId: ME },
        }),
      );
    });

    it("refuses an option that isn't the poll's", async () => {
      const { service, prisma } = setup();
      (prisma.messagePoll.findUnique as Mock).mockResolvedValue({
        id: "poll1",
        options: [{ id: "o1" }],
        votes: [],
      });

      await expectCode(
        service.vote(ME, "m1", "elsewhere"),
        ErrorCode.ChatPollOptionNotFound,
      );
    });
  });

  describe("message tools", () => {
    it("tells the viewer which cards are of works they already track", async () => {
      const { service, prisma } = setup();
      (prisma.message.findMany as Mock).mockResolvedValue([
        messageRow({ embeds: [SEVERANCE] }),
      ]);
      (prisma.mediaEntry.findMany as Mock).mockResolvedValue([
        { mediaItemId: "media-1" },
      ]);

      const page = await service.messages(
        ME,
        "cv1",
        parsePageQuery(undefined, undefined, 40),
      );

      expect(page.items[0].works[0].inLibrary).toBe(true);
    });

    it("keeps a conversation's pins under the limit", async () => {
      const { service, prisma } = setup();
      (prisma.message.count as Mock).mockResolvedValue(50);

      await expectCode(service.pin(ME, "m1", true), ErrorCode.ChatPinLimit);
      expect(prisma.message.update).not.toHaveBeenCalled();
    });

    it("pins for both members", async () => {
      const { service, prisma, events } = setup();
      (prisma.message.findUniqueOrThrow as Mock).mockResolvedValue(
        messageRow({ pinnedAt: new Date() }),
      );

      await service.pin(ME, "m1", true);

      expect(prisma.message.update).toHaveBeenCalledWith({
        where: { id: "m1" },
        data: { pinnedAt: expect.any(Date) },
      });
      const emitted = (events.emitToUser as Mock).mock.calls.map(
        ([, , event]) => event.message.pinned,
      );
      expect(emitted).toEqual([true, true]);
    });

    it("marks a conversation unread from a message on", async () => {
      const { service, prisma } = setup();

      await service.markUnreadFrom(ME, "m1");

      expect(prisma.conversationMember.update).toHaveBeenCalledWith({
        where: { conversationId_userId: { conversationId: "cv1", userId: ME } },
        data: { lastReadAt: new Date("2026-10-06T21:33:59.999Z") },
      });
    });

    it("forwards a copy, marked forwarded, with its cards", async () => {
      const { service, prisma } = setup();
      fromAnotherConversation(prisma);
      (prisma.message.findUniqueOrThrow as Mock).mockResolvedValue(
        messageRow({
          text: "La fin !",
          replyToId: "m0",
          embeds: [{ ...SEVERANCE, id: "e1", messageId: "m1", position: 0 }],
        }),
      );

      const sent = await service.forward(ME, "m1", [LEA]);

      expect(sent).toBe(1);
      // The quote stays behind: it points into a conversation the friend isn't in.
      const { data } = (prisma.message.create as Mock).mock.calls[0][0];
      expect(data.replyToId).toBeUndefined();
      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            text: "La fin !",
            forwarded: true,
            embeds: { create: [{ ...SEVERANCE, position: 0 }] },
          }),
        }),
      );
    });

    it("doesn't forward a message back into its own conversation", async () => {
      const { service, prisma } = setup();
      (prisma.message.findUniqueOrThrow as Mock).mockResolvedValue(
        messageRow(),
      );

      await expectCode(
        service.forward(ME, "m1", [LEA]),
        ErrorCode.ChatForwardToOrigin,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("searches the text, case aside, from two characters on", async () => {
      const { service, prisma } = setup();

      expect(await service.search(ME, "cv1", " a ")).toEqual([]);
      expect(prisma.message.findMany).not.toHaveBeenCalled();

      await service.search(ME, "cv1", "Helly");
      expect(prisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            conversationId: "cv1",
            deletedAt: null,
            text: { contains: "Helly", mode: "insensitive" },
          },
        }),
      );
    });

    it("lists each shared work once, from its latest card", async () => {
      const { service, prisma } = setup();
      const card = (messageId: string, authorId: string, at: string) => ({
        ...SEVERANCE,
        id: `e-${messageId}`,
        messageId,
        position: 0,
        message: { authorId, createdAt: new Date(at) },
      });
      (prisma.messageEmbed as unknown as { findMany: Mock }).findMany = vi
        .fn()
        .mockResolvedValue([
          card("m2", LEA, "2026-10-08T10:00:00Z"),
          card("m1", ME, "2026-10-07T10:00:00Z"),
        ]);

      const works = await service.works(ME, "cv1");

      expect(works).toEqual([
        {
          ...SEVERANCE_SEEN,
          inLibrary: false,
          removed: false,
          messageId: "m2",
          sharedAt: "2026-10-08T10:00:00.000Z",
          mine: false,
        },
      ]);
    });

    // SetNull on its WorkTarget (docs/adr/0003-data-model.md).
    it("keeps a card whose work was deleted, marked removed", async () => {
      const { service, prisma } = setup();
      (prisma.messageEmbed as unknown as { findMany: Mock }).findMany = vi
        .fn()
        .mockResolvedValue([
          {
            ...SEVERANCE,
            targetType: null,
            targetId: null,
            id: "e-m1",
            messageId: "m1",
            position: 0,
            message: { authorId: LEA, createdAt: new Date("2026-10-07") },
          },
        ]);

      const [work] = await service.works(ME, "cv1");

      expect(work).toMatchObject({
        title: SEVERANCE.title,
        inLibrary: false,
        removed: true,
      });
    });

    it("forwards nothing when one recipient isn't a friend", async () => {
      const { service, prisma } = setup();
      fromAnotherConversation(prisma);
      (prisma.message.findUniqueOrThrow as Mock).mockResolvedValue(
        messageRow(),
      );

      await expectCode(
        service.forward(ME, "m1", [LEA, ZOE]),
        ErrorCode.ChatNotFriends,
      );
      expect(prisma.message.create).not.toHaveBeenCalled();
    });
  });

  it("hides a conversation from whoever the other member blocked", async () => {
    const { conversations } = setup({ blockedByPeer: true });

    await expectCode(
      conversations.get(ME, "cv1"),
      ErrorCode.ChatConversationNotFound,
    );
  });

  it("only lets the author edit or delete a message", async () => {
    const { service } = setup();

    await expectCode(
      service.edit(ME, "m1", "Modifié"),
      ErrorCode.ChatForbidden,
    );
    await expectCode(service.remove(ME, "m1"), ErrorCode.ChatForbidden);
  });

  it("only marks a message edited when its text or spoiler changed", async () => {
    const { service, prisma } = setup();
    (prisma.message.findUnique as Mock).mockResolvedValue({
      id: "m1",
      authorId: ME,
      conversationId: "cv1",
      deletedAt: null,
      pinnedAt: null,
      createdAt: new Date("2026-10-06T21:34:00Z"),
      text: "Salut",
      spoiler: false,
    });
    const editedAt = () =>
      (prisma.message.update as Mock).mock.calls.at(-1)?.[0].data.editedAt;

    await service.edit(ME, "m1", "Salut");
    expect(editedAt()).toBeUndefined();

    await service.edit(ME, "m1", "Salut !");
    expect(editedAt()).toBeInstanceOf(Date);
  });

  describe("read receipts and presence are reciprocal", () => {
    it("tells the other member about a read only when both show read receipts", async () => {
      const shared = setup();
      await shared.conversations.markRead(ME, "cv1");
      expect(
        (shared.events.emitToUser as Mock).mock.calls.map(([user]) => user),
      ).toEqual([ME, LEA]);

      const hidden = setup();
      (hidden.prisma.conversationMember.findUnique as Mock).mockResolvedValue(
        membership({ me: { chatShowReadReceipts: false } }),
      );
      await hidden.conversations.markRead(ME, "cv1");
      expect(
        (hidden.events.emitToUser as Mock).mock.calls.map(([user]) => user),
      ).toEqual([ME]);
    });

    it("leaves the peer's presence and last read unknown when the viewer hides theirs", async () => {
      const { conversations, prisma } = setup({ online: true });
      (prisma.user.findUniqueOrThrow as Mock).mockResolvedValue({
        id: ME,
        preferences: { chatShowPresence: false, chatShowReadReceipts: false },
      });

      const conversation = await conversations.get(ME, "cv1");

      expect(conversation.peerOnline).toBeNull();
      expect(conversation.peerLastReadAt).toBeNull();
    });

    it("shows them when both share them", async () => {
      const { conversations } = setup({ online: true });

      const conversation = await conversations.get(ME, "cv1");

      expect(conversation.peerOnline).toBe(true);
      expect(conversation.peerLastReadAt).toBe("2026-10-06T21:43:00.000Z");
    });
  });
});
