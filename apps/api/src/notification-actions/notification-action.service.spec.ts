import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  COMMENT_TEXT_MAX_LENGTH,
  MESSAGE_TEXT_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import { GameSource, GameStatus } from "@loomkeep/shared/enums";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatService } from "../chat/chat.service";
import { ConversationService } from "../chat/conversation.service";
import type { CommentService } from "../comments/comment.service";
import type { GameLibraryService } from "../games/game-library.service";
import type { MediaLibraryService } from "../media/media-library.service";
import {
  type ActionClaims,
  NotificationAction,
  signAction,
} from "../notifications/notification-action";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { FollowService } from "../social/follow.service";
import { NotificationActionService } from "./notification-action.service";

// POST /notifications/actions is public: the signed token is the only
// credential, so what it may do on whose behalf is locked down here.

const ACCOUNT = { id: "user-1", suspendedUntil: null as Date | null };

function make(subscription: unknown = { user: ACCOUNT }) {
  const prisma = {
    pushSubscription: { findUnique: vi.fn().mockResolvedValue(subscription) },
    mediaEntry: { findFirst: vi.fn().mockResolvedValue(null) },
    gameEntry: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  const chat = {
    send: vi.fn(),
    markRead: vi.fn(),
    isUnread: vi.fn().mockResolvedValue(true),
  };
  const follows = {
    acceptRequest: vi.fn(),
    rejectRequest: vi.fn(),
    follow: vi.fn(),
  };
  const comments = { create: vi.fn() };
  const library = { upsertEntry: vi.fn() };
  const games = { upsertEntry: vi.fn() };
  const notifications = {
    claimUnread: vi.fn().mockResolvedValue(true),
    markUnread: vi.fn().mockResolvedValue(undefined),
  };
  const service = new NotificationActionService(
    prisma as unknown as PrismaService,
    chat as unknown as ChatService,
    chat as unknown as ConversationService,
    follows as unknown as FollowService,
    comments as unknown as CommentService,
    library as unknown as MediaLibraryService,
    games as unknown as GameLibraryService,
    notifications as unknown as NotificationService,
  );
  return {
    service,
    prisma,
    chat,
    follows,
    comments,
    library,
    games,
    notifications,
  };
}

const token = (claims: Partial<Omit<ActionClaims, "expiresAt">> = {}) =>
  signAction({
    action: NotificationAction.FOLLOW_ACCEPT,
    target: { followId: "follow-1" },
    subscriptionId: "sub-1",
    notificationId: "notif-1",
    ...claims,
  });

const rejectsWith = (promise: Promise<unknown>, code: ErrorCode) =>
  expect(promise).rejects.toMatchObject({ code });

let previousSecret: string | undefined;

beforeEach(() => {
  previousSecret = process.env.JWT_ACCESS_SECRET;
  process.env.JWT_ACCESS_SECRET = "access-secret";
});

afterEach(() => {
  process.env.JWT_ACCESS_SECRET = previousSecret;
});

describe("NotificationActionService.perform — who it acts for", () => {
  it("refuses a token that doesn't verify, before touching anything", async () => {
    const { service, prisma, follows } = make();

    await rejectsWith(
      service.perform(`${token()}x`),
      ErrorCode.NotificationActionInvalid,
    );
    expect(prisma.pushSubscription.findUnique).not.toHaveBeenCalled();
    expect(follows.acceptRequest).not.toHaveBeenCalled();
  });

  it("refuses once the push subscription it was minted for is gone", async () => {
    const { service, follows } = make(null);

    await rejectsWith(
      service.perform(token()),
      ErrorCode.NotificationActionInvalid,
    );
    expect(follows.acceptRequest).not.toHaveBeenCalled();
  });

  it("refuses for a suspended account", async () => {
    const { service, follows } = make({
      user: { ...ACCOUNT, suspendedUntil: new Date(Date.now() + 60_000) },
    });

    await rejectsWith(
      service.perform(token()),
      ErrorCode.NotificationActionInvalid,
    );
    expect(follows.acceptRequest).not.toHaveBeenCalled();
  });

  it("acts for the subscription's owner, marking the notification read", async () => {
    const { service, prisma, follows, notifications } = make();

    await service.perform(token());

    expect(prisma.pushSubscription.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "sub-1" } }),
    );
    expect(follows.acceptRequest).toHaveBeenCalledWith("user-1", "follow-1");
    expect(notifications.claimUnread).toHaveBeenCalledWith("user-1", "notif-1");
  });

  it("gives the notification back, unread, when the action fails", async () => {
    const { service, follows, notifications } = make();
    follows.acceptRequest.mockRejectedValue(new Error("gone"));

    await expect(service.perform(token())).rejects.toThrow("gone");
    expect(notifications.markUnread).toHaveBeenCalledWith("user-1", "notif-1");
  });
});

describe("NotificationActionService.perform — replays", () => {
  it("refuses a token whose notification was already read or deleted", async () => {
    const { service, follows, notifications } = make();
    notifications.claimUnread.mockResolvedValue(false);

    await rejectsWith(
      service.perform(token()),
      ErrorCode.NotificationActionInvalid,
    );
    expect(follows.acceptRequest).not.toHaveBeenCalled();
    expect(notifications.markUnread).not.toHaveBeenCalled();
  });

  it("refuses the same token pressed a second time", async () => {
    const { service, follows, notifications } = make();
    notifications.claimUnread
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const once = token();

    await service.perform(once);
    await rejectsWith(
      service.perform(once),
      ErrorCode.NotificationActionInvalid,
    );
    expect(follows.acceptRequest).toHaveBeenCalledOnce();
  });

  it("leaves a work already tracked as it is when it is planned again", async () => {
    const { service, prisma, games, library } = make();
    prisma.gameEntry.findFirst.mockResolvedValue({ id: "game-entry-1" });
    prisma.mediaEntry.findFirst.mockResolvedValue({ id: "media-entry-1" });

    await service.perform(
      token({
        action: NotificationAction.PLAN_WORK,
        target: { domain: "game", sourceId: "1942" },
      }),
    );
    await service.perform(
      token({
        action: NotificationAction.PLAN_WORK,
        target: { source: "TMDB", sourceId: "95396", type: "SERIES" },
      }),
    );

    expect(games.upsertEntry).not.toHaveBeenCalled();
    expect(library.upsertEntry).not.toHaveBeenCalled();
  });
});

describe("NotificationActionService.perform — replies", () => {
  // Signed per test: the secret is only set in beforeEach.
  const chatReply = () =>
    token({
      action: NotificationAction.CHAT_REPLY,
      target: { conversationId: "conv-1", messageId: "msg-1" },
    });

  it("sends the trimmed reply to the conversation", async () => {
    const { service, chat } = make();

    await service.perform(chatReply(), "  on my way  ");

    expect(chat.send).toHaveBeenCalledWith("user-1", "conv-1", "on my way");
  });

  it.each([
    ["no text", undefined],
    ["only spaces", "   "],
    ["a message over the limit", "a".repeat(MESSAGE_TEXT_MAX_LENGTH + 1)],
  ])("refuses a reply with %s", async (_, text) => {
    const { service, chat } = make();

    await rejectsWith(
      service.perform(chatReply(), text),
      ErrorCode.ValidationFailed,
    );
    expect(chat.send).not.toHaveBeenCalled();
  });

  it("caps a comment reply at the comment limit, under the message one", async () => {
    const { service, comments } = make();
    const commentReply = token({
      action: NotificationAction.COMMENT_REPLY,
      target: { targetType: "MEDIA", targetId: "media-1", parentId: "c-1" },
    });

    await rejectsWith(
      service.perform(commentReply, "a".repeat(COMMENT_TEXT_MAX_LENGTH + 1)),
      ErrorCode.ValidationFailed,
    );
    await service.perform(commentReply, "agreed");

    expect(comments.create).toHaveBeenCalledOnce();
    expect(comments.create).toHaveBeenCalledWith("user-1", {
      targetType: "MEDIA",
      targetId: "media-1",
      parentId: "c-1",
      text: "agreed",
    });
  });
});

describe("NotificationActionService.perform — every other action", () => {
  it("routes the follow buttons to their own calls", async () => {
    const { service, follows } = make();

    await service.perform(
      token({
        action: NotificationAction.FOLLOW_REJECT,
        target: { followId: "f-2" },
      }),
    );
    await service.perform(
      token({
        action: NotificationAction.FOLLOW_BACK,
        target: { username: "bob" },
      }),
    );

    expect(follows.rejectRequest).toHaveBeenCalledWith("user-1", "f-2");
    expect(follows.follow).toHaveBeenCalledWith("user-1", "bob");
  });

  it("marks a conversation read", async () => {
    const { service, chat } = make();

    await service.perform(
      token({
        action: NotificationAction.CHAT_READ,
        target: { conversationId: "conv-1", messageId: "msg-1" },
      }),
    );

    expect(chat.markRead).toHaveBeenCalledWith("user-1", "conv-1");
  });

  it("plans a game in the backlog, and any other work as planned", async () => {
    const { service, games, library } = make();

    await service.perform(
      token({
        action: NotificationAction.PLAN_WORK,
        target: { domain: "game", sourceId: "1942" },
      }),
    );
    await service.perform(
      token({
        action: NotificationAction.PLAN_WORK,
        target: { source: "TMDB", sourceId: "95396", type: "SERIES" },
      }),
    );

    expect(games.upsertEntry).toHaveBeenCalledWith("user-1", {
      source: GameSource.IGDB,
      sourceId: "1942",
      status: GameStatus.BACKLOG,
    });
    expect(library.upsertEntry).toHaveBeenCalledWith("user-1", {
      source: "TMDB",
      sourceId: "95396",
      type: "SERIES",
      status: "PLANNED",
    });
  });

  it("only marks the notification read for MARK_READ and TEST", async () => {
    const { service, notifications } = make();

    await service.perform(token({ action: NotificationAction.MARK_READ }));
    await service.perform(token({ action: NotificationAction.TEST }));

    expect(notifications.claimUnread).toHaveBeenCalledTimes(2);
    expect(notifications.markUnread).not.toHaveBeenCalled();
  });

  it("refuses TEST_FAILURE, as the sample of a failed action", async () => {
    const { service, notifications } = make();

    await rejectsWith(
      service.perform(token({ action: NotificationAction.TEST_FAILURE })),
      ErrorCode.NotificationActionInvalid,
    );
    expect(notifications.markUnread).toHaveBeenCalledWith("user-1", "notif-1");
  });
});

// A chat push has no bell entry to spend: its buttons stayed valid for the
// token's 7 days, and "reply" pressed again posted a new message (audit
// 2026-11-17, SEC-14).
describe("NotificationActionService.perform — chat buttons", () => {
  const chatToken = (action: NotificationAction, messageId?: string) =>
    token({
      action,
      target: { conversationId: "conv-1", ...(messageId && { messageId }) },
      notificationId: undefined,
    });

  it("refuses a reply once the conversation was read past the message", async () => {
    const { service, chat } = make();
    chat.isUnread.mockResolvedValue(false);

    await rejectsWith(
      service.perform(chatToken(NotificationAction.CHAT_REPLY, "msg-1"), "hi"),
      ErrorCode.NotificationActionInvalid,
    );
    expect(chat.isUnread).toHaveBeenCalledWith("user-1", "conv-1", "msg-1");
    expect(chat.send).not.toHaveBeenCalled();
  });

  it("refuses a chat button minted without the message it announced", async () => {
    const { service, chat } = make();

    await rejectsWith(
      service.perform(chatToken(NotificationAction.CHAT_READ)),
      ErrorCode.NotificationActionInvalid,
    );
    expect(chat.markRead).not.toHaveBeenCalled();
  });

  it("acts while the message is still unread", async () => {
    const { service, chat } = make();

    await service.perform(
      chatToken(NotificationAction.CHAT_REPLY, "msg-1"),
      "hi",
    );

    expect(chat.send).toHaveBeenCalledWith("user-1", "conv-1", "hi");
  });
});
