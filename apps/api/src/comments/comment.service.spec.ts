import { DEFAULT_INSTANCE_SETTINGS } from "@loomkeep/shared/contracts";
import type { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { type Mock, vi } from "vitest";
import { AppException } from "../common/app.exception";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import type { EventsGateway } from "../events/events.gateway";
import { setStoredInstanceSettings } from "../instance-settings/instance-settings.store";
import { notificationCopy } from "../notifications/notification-copy";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import type { ViewerRelation } from "../social/visibility.util";
import { stubAchievements, stubXp } from "../test-utils/stubs";
import { CommentMentionService } from "./comment-mention.service";
import { CommentNotifierService } from "./comment-notifier.service";
import { CommentService, REPLY_PREVIEW_LIMIT } from "./comment.service";

const FIRST_PAGE = parsePageQuery("1", "20", 20);

const TARGET_ROW = {
  id: "target-1",
  type: "SERIES",
  canonicalSource: "TMDB",
  externalIds: [],
};

// One row whatever the id asked for: looked up to exist, then to be linked.
const targetTable = (row: object) => ({
  findUnique: vi.fn().mockResolvedValue(row),
  findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
    Promise.resolve(where.id.in.map((id) => ({ ...row, id }))),
  ),
});

const AUTHOR = {
  id: "author",
  username: "author",
  displayName: "Author",
  profileAccess: "PUBLIC",
  hideProgression: false,
};

// Not exercised by most of these tests — kept plain so isGamificationEnabled
// resolves to `false` (config unset, flag fallback false), matching the
// deployment default.
const CONFIG = { get: vi.fn() } as unknown as ConfigService;

function relation(over: Partial<ViewerRelation> = {}): ViewerRelation {
  return {
    isSelf: false,
    following: false,
    requested: false,
    followsYou: false,
    isFriend: false,
    blocking: false,
    blockedByTarget: false,
    isAdmin: false,
    ...over,
  };
}

function commentRow(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: "c1",
    targetType: "MEDIA",
    targetId: "m1",
    parentId: null,
    authorId: AUTHOR.id,
    text: "hello",
    spoilerTag: false,
    editedAt: null,
    deletedAt: null,
    deletedByAdmin: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    author: AUTHOR,
    mentions: [],
    // list() reads both through the nested include on its single query.
    replies: [],
    _count: { replies: 0 },
    ...over,
  };
}

/** Whose blocks a query asks for: the first side of `blockedEitherWayIds`. */
const actorOf = (where: Prisma.BlockWhereInput | undefined) =>
  (where?.OR as Prisma.BlockWhereInput[])[0].blockerId;

function make(
  overrides: Partial<{
    comment: Partial<Record<string, Mock>>;
    reaction: Partial<Record<string, Mock>>;
    episodeWatch: Partial<Record<string, Mock>>;
    season: Partial<Record<string, Mock>>;
    mediaEntry: Partial<Record<string, Mock>>;
    gameEntry: Partial<Record<string, Mock>>;
    bookEntry: Partial<Record<string, Mock>>;
    block: Partial<Record<string, Mock>>;
    user: Partial<Record<string, Mock>>;
    relations: Record<string, ViewerRelation>;
  }> = {},
) {
  const prisma = {
    comment: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
      ...overrides.comment,
    },
    commentReaction: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      upsert: vi.fn().mockResolvedValue({ id: "reaction-1" }),
      findUnique: vi.fn().mockResolvedValue(null),
      deleteMany: vi.fn(),
      ...overrides.reaction,
    },
    episodeWatch: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.episodeWatch,
    },
    season: {
      findUnique: vi.fn().mockResolvedValue(null),
      ...overrides.season,
    },
    episode: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    mediaEntry: {
      findMany: vi.fn().mockResolvedValue([{ mediaItemId: "m1" }]),
      ...overrides.mediaEntry,
    },
    gameEntry: {
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.gameEntry,
    },
    bookEntry: {
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.bookEntry,
    },
    block: {
      findMany: vi
        .fn()
        .mockImplementation(({ where }: Prisma.BlockFindManyArgs) =>
          Promise.resolve(
            Object.entries(overrides.relations ?? {}).flatMap(([id, rel]) => [
              ...(rel.blocking
                ? [{ blockerId: actorOf(where), blockedId: id }]
                : []),
              ...(rel.blockedByTarget
                ? [{ blockerId: id, blockedId: actorOf(where) }]
                : []),
            ]),
          ),
        ),
      findFirst: vi.fn().mockResolvedValue(null),
      ...overrides.block,
    },
    user: {
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.user,
    },
    // Present by default: create() checks the target exists before writing a
    // comment against it, to answer a typed 404 before its foreign key fails.
    // The test for that guard overrides these back to null.
    // Shaped for both readers of these tables: workTargetExists() only needs a
    // row to exist, resolveWorkHref() destructures canonicalSource/externalIds.
    // An empty externalIds keeps the href null, as it was when these mocks
    // returned nothing at all.
    mediaItem: targetTable(TARGET_ROW),
    gameItem: targetTable(TARGET_ROW),
    bookItem: targetTable(TARGET_ROW),
    musicItem: targetTable(TARGET_ROW),
    userScore: { findMany: vi.fn().mockResolvedValue([]) },
    commentMention: { findMany: vi.fn().mockResolvedValue([]) },
    commentThreadRead: { upsert: vi.fn() },
  } as unknown as PrismaService;

  const notifications = {
    create: vi.fn(),
    copyFor: () => notificationCopy("fr"),
  } as unknown as NotificationService;
  const xp = stubXp();
  const achievements = stubAchievements();
  const blocks = new BlockService(prisma);
  const events = {
    emitToCommentsThread: vi.fn(),
    emitToUser: vi.fn(),
  } as unknown as EventsGateway;

  const mentions = new CommentMentionService(prisma, blocks);

  return {
    svc: new CommentService(
      prisma,
      xp,
      CONFIG,
      achievements,
      blocks,
      events,
      mentions,
      new CommentNotifierService(prisma, notifications, CONFIG, blocks, events),
    ),
    mentions,
    prisma,
    notifications,
    xp,
    achievements,
    events,
  };
}

describe("CommentService.list — spoiler masking", () => {
  it("masks a comment its author tagged as spoiler", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            targetType: "EPISODE",
            targetId: "e1",
            spoilerTag: true,
          }),
        ]),
      },
    });
    const page = await svc.list("viewer", "EPISODE" as never, "e1", FIRST_PAGE);
    expect(page.items[0].masked).toBe(true);
  });

  it("does not mask a comment without a spoiler tag", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            targetType: "MEDIA",
            targetId: "m1",
            spoilerTag: false,
          }),
        ]),
      },
    });
    const page = await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);
    expect(page.items[0].masked).toBe(false);
  });

  it("never masks MUSIC even if the row somehow carries a spoiler tag", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            targetType: "MUSIC",
            targetId: "al1",
            spoilerTag: true,
          }),
        ]),
      },
    });
    const page = await svc.list("viewer", "MUSIC" as never, "al1", FIRST_PAGE);
    expect(page.items[0].masked).toBe(false);
  });
});

describe("CommentService.list — Figurant pseudonym", () => {
  it("replaces a GHOST author's identity for another viewer", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            author: { ...AUTHOR, id: "ghost1", profileAccess: "GHOST" },
          }),
        ]),
      },
    });
    const page = await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);
    expect(page.items[0].author!.anonymized).toBe(true);
    expect(page.items[0].author!.username).toBe("");
    expect(page.items[0].author!.displayName).toMatch(/^Figurant #\d{6}$/u);
  });

  it("shows the real identity to the Figurant author themself", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            authorId: "ghost1",
            author: { ...AUTHOR, id: "ghost1", profileAccess: "GHOST" },
          }),
        ]),
      },
    });
    const page = await svc.list("ghost1", "MEDIA" as never, "m1", FIRST_PAGE);
    expect(page.items[0].author!.anonymized).toBeUndefined();
    expect(page.items[0].author!.username).toBe("author");
  });
});

describe("CommentService.list — blocking", () => {
  it("filters repeated authors and both block directions in one query", async () => {
    const { svc, prisma } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([
          commentRow({
            id: "c1",
            authorId: "a",
            author: { ...AUTHOR, id: "a" },
          }),
          commentRow({
            id: "c2",
            authorId: "b",
            author: { ...AUTHOR, id: "b" },
          }),
          commentRow({
            id: "c3",
            authorId: "a",
            author: { ...AUTHOR, id: "a" },
          }),
          commentRow({
            id: "self",
            authorId: "viewer",
            author: { ...AUTHOR, id: "viewer" },
          }),
          commentRow({ id: "former", authorId: null, author: null }),
        ]),
      },
      relations: {
        a: relation({ blocking: true }),
        b: relation({ blockedByTarget: true }),
      },
    });
    const result = await svc.list(
      "viewer",
      "MEDIA",
      "m1",
      parsePageQuery("1", "20", 20),
    );
    expect(result.items.map((row) => row.id)).toEqual(["self", "former"]);
    expect(prisma.block.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.block.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { blockerId: "viewer", blockedId: { in: ["a", "b"] } },
          { blockedId: "viewer", blockerId: { in: ["a", "b"] } },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });
  });
  it("drops comments from a blocked author", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValueOnce([
          commentRow({
            id: "blocked",
            authorId: "stranger",
            author: { ...AUTHOR, id: "stranger" },
          }),
        ]),
      },
      relations: { stranger: relation({ blocking: true }) },
    });
    const page = await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);
    expect(page.items).toHaveLength(0);
  });
});

describe("CommentService.list — reply preview", () => {
  function replies(count: number) {
    return Array.from({ length: count }, (_, i) =>
      commentRow({ id: `r${i}`, parentId: "c1" }),
    );
  }

  it("embeds only the preview slice, however many replies the thread holds", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([
          commentRow({
            // What Prisma returns for `take: -REPLY_PREVIEW_LIMIT`: the tail
            // only, with the real total alongside it.
            replies: replies(REPLY_PREVIEW_LIMIT),
            _count: { replies: 250 },
          }),
        ]),
      },
    });

    const page = await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);

    expect(page.items[0].replies).toHaveLength(REPLY_PREVIEW_LIMIT);
    expect(page.items[0].replyCount).toBe(250);
  });

  it("asks the database for the preview slice rather than the whole thread", async () => {
    const findMany = vi.fn().mockResolvedValue([commentRow()]);
    const { svc } = make({ comment: { findMany } });

    await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);

    // Replies must share the bounded query so one popular thread cannot
    // decide the response size.
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].include.replies.take).toBe(
      -REPLY_PREVIEW_LIMIT,
    );
  });

  it("drops a blocked author from the preview without touching the count", async () => {
    const { svc } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([
          commentRow({
            replies: [
              commentRow({ id: "r0", parentId: "c1" }),
              commentRow({
                id: "r1",
                parentId: "c1",
                authorId: "stranger",
                author: { ...AUTHOR, id: "stranger" },
              }),
            ],
            _count: { replies: 2 },
          }),
        ]),
      },
      relations: { stranger: relation({ blocking: true }) },
    });

    const page = await svc.list("viewer", "MEDIA" as never, "m1", FIRST_PAGE);

    expect(page.items[0].replies.map((r) => r.id)).toEqual(["r0"]);
    expect(page.items[0].replyCount).toBe(2);
  });
});

describe("CommentService.listReplies", () => {
  it("pages one thread newest-first and reports whether more remain", async () => {
    const findMany = vi
      .fn()
      .mockResolvedValue([
        commentRow({ id: "r0", parentId: "c1" }),
        commentRow({ id: "r1", parentId: "c1" }),
      ]);
    const { svc } = make({ comment: { findMany } });

    const page = await svc.listReplies(
      "viewer",
      "c1",
      parsePageQuery("1", "1", 20),
    );

    expect(page.items.map((r) => r.id)).toEqual(["r0"]);
    expect(page.hasMore).toBe(true);
    expect(findMany.mock.calls[0][0].orderBy[0]).toEqual({ createdAt: "desc" });
    expect(findMany.mock.calls[0][0].where).toEqual({
      parentId: "c1",
      deletedAt: null,
    });
  });
});

describe("CommentService.create", () => {
  it("refuses a root comment whose target does not exist", async () => {
    const { svc, prisma } = make({
      comment: { create: vi.fn() },
    });
    (prisma.mediaItem.findUnique as Mock).mockResolvedValue(null);

    await expect(
      svc.create(AUTHOR.id, {
        targetType: "MEDIA",
        targetId: "does-not-exist",
        text: "a comment on nothing at all",
      }),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it("evaluates the comment-family achievements after posting, regardless of the XP length threshold", async () => {
    const { svc, achievements } = make({
      comment: {
        create: vi.fn().mockResolvedValue(commentRow({ id: "c1", text: "hi" })), // under the 15-char XP threshold
      },
    });

    await svc.create("viewer", {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "hi",
    });

    expect(achievements.evaluate).toHaveBeenCalledWith("viewer", [
      "first_comment",
      "chatterbox_bronze",
      "chatterbox_silver",
      "chatterbox_gold",
      "icebreaker",
    ]);
  });

  it("rejects replying to a reply (flat + one level only)", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reply1",
          authorId: "someone",
          parentId: "root1",
        }),
      },
    });
    await expect(
      svc.create("viewer", {
        targetType: "MEDIA" as never,
        targetId: "m1",
        parentId: "reply1",
        text: "hi",
      }),
    ).rejects.toThrow();
  });

  it("notifies the parent author on a reply, not itself", async () => {
    const { svc, notifications } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "root1",
          authorId: "parentAuthor",
          parentId: null,
        }),
        create: vi
          .fn()
          .mockResolvedValue(
            commentRow({ id: "reply1", parentId: "root1", authorId: "viewer" }),
          ),
      },
    });
    await svc.create("viewer", {
      targetType: "MEDIA" as never,
      targetId: "m1",
      parentId: "root1",
      text: "thanks",
    });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "parentAuthor",
        type: "COMMENT_REPLY",
      }),
    );
  });

  it("always targets whatever its parent targets, ignoring a mismatched body", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "root1",
          authorId: "parentAuthor",
          parentId: null,
          targetType: "MEDIA",
          targetId: "m1",
        }),
        create: vi
          .fn()
          .mockResolvedValue(
            commentRow({ id: "reply1", parentId: "root1", authorId: "viewer" }),
          ),
      },
    });
    await svc.create("viewer", {
      // A client claiming MUSIC (never masked) on a reply to a MEDIA thread
      // must not be able to smuggle a different target than its parent.
      targetType: "MUSIC" as never,
      targetId: "al1",
      parentId: "root1",
      text: "thanks",
    });
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ targetType: "MEDIA", targetId: "m1" }),
      }),
    );
  });

  it("rejects a reply when the parent author blocked the commenter", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "root1",
          authorId: "parentAuthor",
          parentId: null,
        }),
        create: vi
          .fn()
          .mockResolvedValue(
            commentRow({ id: "reply1", parentId: "root1", authorId: "viewer" }),
          ),
      },
      block: { findFirst: vi.fn().mockResolvedValue({ id: "b1" }) },
    });
    await expect(
      svc.create("viewer", {
        targetType: "MEDIA" as never,
        targetId: "m1",
        parentId: "root1",
        text: "thanks",
      }),
    ).rejects.toThrow();
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it("notifies only a participant deliberately selected as a mention", async () => {
    const bob = {
      ...AUTHOR,
      id: "bobId",
      username: "bob",
      displayName: "Bob",
    };
    const { svc, notifications, prisma } = make({
      comment: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ authorId: bob.id, author: bob }]),
        create: vi.fn().mockResolvedValue(
          commentRow({
            text: "hey @author and @bob",
            mentions: [{ userId: bob.id, user: bob, start: 16 }],
          }),
        ),
      },
    });
    await svc.create(AUTHOR.id, {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "hey @author and @bob",
      mentions: [
        { userId: AUTHOR.id, start: 4 },
        { userId: bob.id, start: 16 },
      ],
    });
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "bobId", type: "COMMENT_MENTION" }),
    );
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          mentions: { create: [{ userId: bob.id, start: 16 }] },
        }),
      }),
    );
  });

  it("keeps raw @text as text when no recipient was selected", async () => {
    const { svc, notifications, prisma } = make({
      comment: {
        create: vi.fn().mockResolvedValue(commentRow({ text: "hey @ghosty" })),
      },
    });
    await svc.create(AUTHOR.id, {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "hey @ghosty",
    });
    expect(notifications.create).not.toHaveBeenCalled();
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          mentions: { create: [] },
        }),
      }),
    );
  });

  it("keeps a stale mention picker selection out of the comment", async () => {
    const { svc, notifications, prisma } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue(commentRow({ text: "hey @bob" })),
      },
    });
    await svc.create(AUTHOR.id, {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "hey @bob",
      mentions: [{ userId: "former-participant", start: 4 }],
    });
    expect(notifications.create).not.toHaveBeenCalled();
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mentions: { create: [] } }),
      }),
    );
  });

  it("drops a mention when either participant blocked the other", async () => {
    const bob = { ...AUTHOR, id: "bobId", username: "bob" };
    const { svc, notifications, prisma } = make({
      comment: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ authorId: bob.id, author: bob }]),
        create: vi.fn().mockResolvedValue(commentRow({ text: "hey @bob" })),
      },
      relations: { [bob.id]: relation({ blocking: true }) },
    });
    await svc.create(AUTHOR.id, {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "hey @bob",
      mentions: [{ userId: bob.id, start: 4 }],
    });
    expect(notifications.create).not.toHaveBeenCalled();
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mentions: { create: [] } }),
      }),
    );
  });

  it("keeps two deliberate occurrences of the same participant distinct", async () => {
    const bob = { ...AUTHOR, id: "bobId", username: "bob" };
    const { svc, prisma } = make({
      comment: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ authorId: bob.id, author: bob }]),
        create: vi.fn().mockResolvedValue(
          commentRow({
            text: "@bob says @bob",
            mentions: [
              { userId: bob.id, user: bob, start: 0 },
              { userId: bob.id, user: bob, start: 10 },
            ],
          }),
        ),
      },
    });
    await svc.create(AUTHOR.id, {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "@bob says @bob",
      mentions: [
        { userId: bob.id, start: 0 },
        { userId: bob.id, start: 10 },
      ],
    });
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          mentions: {
            create: [
              { userId: bob.id, start: 0 },
              { userId: bob.id, start: 10 },
            ],
          },
        }),
      }),
    );
  });
});

describe("CommentMentionService.participants", () => {
  it("offers recent channel authors, filters the username search and hides blocks", async () => {
    const lo = {
      ...AUTHOR,
      id: "lo-id",
      username: "logan",
      displayName: "Logan",
      avatarUpdatedAt: null,
    };
    const blocked = {
      ...AUTHOR,
      id: "blocked-id",
      username: "louis",
      displayName: "Louis",
      avatarUpdatedAt: null,
    };
    const self = {
      ...AUTHOR,
      id: "viewer",
      username: "loviewer",
      avatarUpdatedAt: null,
    };
    const { mentions, prisma } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([
          { authorId: self.id, author: self },
          { authorId: lo.id, author: lo },
          { authorId: blocked.id, author: blocked },
        ]),
      },
      relations: {
        [blocked.id]: relation({ blocking: true }),
      },
    });

    await expect(
      mentions.participants("viewer", "MEDIA" as never, "m1", "lo"),
    ).resolves.toEqual([
      expect.objectContaining({ username: "logan", avatarUrl: null }),
    ]);

    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          targetType: "MEDIA",
          targetId: "m1",
          author: expect.objectContaining({
            is: expect.objectContaining({
              username: { contains: "lo", mode: "insensitive" },
            }),
          }),
        }),
        distinct: ["authorId"],
      }),
    );
  });
});

describe("CommentService.search", () => {
  it("finds a discussion's comments without the ones a block hides", async () => {
    const { svc, prisma } = make({
      comment: {
        findMany: vi.fn().mockResolvedValue([
          commentRow({ id: "c1", text: "La fin est folle" }),
          commentRow({
            id: "c2",
            text: "Folle, vraiment",
            authorId: "blocked",
            author: { ...AUTHOR, id: "blocked" },
          }),
        ]),
      },
      relations: { blocked: relation({ blocking: true }) },
    });

    const hits = await svc.search("viewer", "MEDIA" as never, "m1", " folle ");

    expect(hits.map((hit) => hit.id)).toEqual(["c1"]);
    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          text: { contains: "folle", mode: "insensitive" },
          deletedAt: null,
        }),
      }),
    );
  });

  it("doesn't search under the minimum length", async () => {
    const { svc, prisma } = make();
    expect(await svc.search("viewer", "MEDIA" as never, "m1", "f")).toEqual([]);
    expect(prisma.comment.findMany).not.toHaveBeenCalled();
  });
});

describe("CommentService.update", () => {
  it("only marks a comment edited when its text or spoiler changed", async () => {
    const existing = commentRow({ authorId: "viewer", text: "Pareil" });
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue(existing),
        update: vi.fn().mockResolvedValue(existing),
      },
    });
    const editedAt = () =>
      (prisma.comment.update as Mock).mock.calls.at(-1)?.[0].data.editedAt;

    await svc.update("viewer", "c1", { text: "Pareil" });
    expect(editedAt()).toBeUndefined();

    await svc.update("viewer", "c1", { text: "Pas pareil" });
    expect(editedAt()).toBeInstanceOf(Date);
  });
});

describe("CommentService.remove", () => {
  it("rejects deleting someone else's comment", async () => {
    const { svc } = make({
      comment: { findUnique: vi.fn().mockResolvedValue(commentRow()) },
    });
    await expect(svc.remove("someone-else", "c1")).rejects.toThrow();
  });

  it("soft-deletes: clears text and sets deletedAt", async () => {
    const { svc, prisma } = make({
      comment: { findUnique: vi.fn().mockResolvedValue(commentRow()) },
    });
    await svc.remove(AUTHOR.id, "c1");
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "c1" },
        data: expect.objectContaining({ text: null }),
      }),
    );
  });

  it("does not flag a self-delete as an admin takedown", async () => {
    const { svc, prisma } = make({
      comment: { findUnique: vi.fn().mockResolvedValue(commentRow()) },
    });
    await svc.remove(AUTHOR.id, "c1");
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deletedByAdmin: false }),
      }),
    );
  });
});

describe("CommentService.adminRemove", () => {
  it("uses the caller's transaction and emits only after publication", async () => {
    const { svc, prisma, xp, events } = make();
    const tx = {
      comment: {
        findUnique: vi.fn().mockResolvedValue(commentRow()),
        update: vi.fn(),
      },
    } as unknown as Prisma.TransactionClient;

    await svc.adminRemove("c1", tx);

    expect(tx.comment.update).toHaveBeenCalled();
    expect(prisma.comment.update).not.toHaveBeenCalled();
    expect(xp.revokeBySource).toHaveBeenCalledWith(
      AUTHOR.id,
      "Comment",
      ["c1"],
      tx,
    );
    expect(events.emitToCommentsThread).not.toHaveBeenCalled();
    svc.publishAdminRemoval("MEDIA", "m1");
    expect(events.emitToCommentsThread).toHaveBeenCalledWith(
      "MEDIA",
      "m1",
      "comment-changed",
    );
  });

  it("soft-deletes without checking ownership (moderation takedown)", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue(commentRow({ authorId: "someone-else" })),
      },
    });
    await svc.adminRemove("c1");
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "c1" },
        data: expect.objectContaining({ text: null, deletedByAdmin: true }),
      }),
    );
  });

  it("returns the pre-tombstone author/text for the moderation notice", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue(
            commentRow({ authorId: "someone-else", text: "insulte gratuite" }),
          ),
      },
    });
    await expect(svc.adminRemove("c1")).resolves.toEqual({
      authorId: "someone-else",
      text: "insulte gratuite",
      targetType: "MEDIA",
      targetId: "m1",
    });
  });

  it("404s on an already-deleted comment", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue(commentRow({ deletedAt: new Date() })),
      },
    });
    await expect(svc.adminRemove("c1")).rejects.toThrow();
  });
});

describe("CommentService.react", () => {
  it("requires the work to be tracked before reacting", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    });

    await expect(svc.react("viewer", "c1", "LIKE" as never)).rejects.toThrow();
    expect(prisma.commentReaction.upsert).not.toHaveBeenCalled();
  });

  it("looks an episode's series up in the library", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "EPISODE",
          targetId: "e1",
        }),
      },
      season: { findFirst: vi.fn().mockResolvedValue({ mediaItemId: "m9" }) },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    });

    await expect(svc.react("viewer", "c1", "LIKE" as never)).rejects.toThrow();
    expect(prisma.season.findFirst).toHaveBeenCalledWith({
      where: { episodes: { some: { id: "e1" } } },
      select: { mediaItemId: true },
    });
    expect(prisma.mediaEntry.findMany).toHaveBeenCalledWith({
      where: { userId: "viewer", mediaItemId: { in: ["m9"] } },
      select: { mediaItemId: true },
    });
  });

  it("rejects reacting to a blocked account", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      block: { findFirst: vi.fn().mockResolvedValue({ id: "block-1" }) },
    });

    await expect(svc.react("viewer", "c1", "LIKE" as never)).rejects.toThrow();
    expect(prisma.commentReaction.upsert).not.toHaveBeenCalled();
  });

  it("notifies the author once the reaction count reaches the threshold", async () => {
    const { svc, prisma, notifications } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: "c1",
            deletedAt: null,
            authorId: "author",
            targetType: "MEDIA",
            targetId: "m1",
          })
          .mockResolvedValueOnce({ targetType: "MEDIA", targetId: "m1" }),
      },
      reaction: { count: vi.fn().mockResolvedValue(10) },
    });
    Object.assign(
      prisma.mediaItem,
      targetTable({
        ...TARGET_ROW,
        title: "Severance",
        externalIds: [{ source: "TMDB", externalId: "95396" }],
      }),
    );
    await svc.react("someone", "c1", "LIKE" as never);
    // The count and the work travel as data: the bell words them in the
    // reader's own language.
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "author",
        type: "COMMENT_REACTIONS",
        url: "/app/media/series/95396?comment=c1&commentTarget=MEDIA:m1",
        data: { count: 10, workTitle: "Severance" },
      }),
    );
  });

  it("does not re-notify past the threshold", async () => {
    const { svc, notifications } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValueOnce({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      reaction: { count: vi.fn().mockResolvedValue(11) },
    });
    await svc.react("someone", "c1", "LIKE" as never);
    expect(notifications.create).not.toHaveBeenCalled();
  });
});

describe("CommentService — XP wiring", () => {
  it("awards COMMENT_POSTED only when the trimmed text reaches 15 characters", async () => {
    const { svc, xp } = make({
      comment: {
        create: vi
          .fn()
          .mockResolvedValue(commentRow({ id: "c1", text: "too short" })),
      },
    });
    await svc.create("author", {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "too short",
    });
    expect(xp.award).not.toHaveBeenCalled();

    const { svc: svc2, xp: xp2 } = make({
      comment: {
        create: vi
          .fn()
          .mockResolvedValue(
            commentRow({ id: "c2", text: "this comment is long enough" }),
          ),
      },
    });
    await svc2.create("author", {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "this comment is long enough",
    });
    expect(xp2.award).toHaveBeenCalledWith("author", "COMMENT_POSTED", "c2");
  });

  it("revokes COMMENT_POSTED on remove", async () => {
    const { svc, xp } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue(commentRow({ id: "c1", authorId: "author" })),
        update: vi.fn().mockResolvedValue({}),
      },
    });
    await svc.remove("author", "c1");
    expect(xp.revokeBySource).toHaveBeenCalledWith("author", "Comment", ["c1"]);
  });

  it("credits COMMENT_REACTION_RECEIVED to the comment's author, never the reactor", async () => {
    const { svc, xp } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      reaction: { upsert: vi.fn().mockResolvedValue({ id: "reaction-1" }) },
    });
    await svc.react("reactor", "c1", "LIKE" as never);
    expect(xp.award).toHaveBeenCalledWith(
      "author",
      "COMMENT_REACTION_RECEIVED",
      "reaction-1",
    );
    expect(xp.award).not.toHaveBeenCalledWith(
      "reactor",
      expect.anything(),
      expect.anything(),
    );
  });

  it("credits nothing when the author reacts to their own comment", async () => {
    const { svc, xp } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      reaction: { upsert: vi.fn().mockResolvedValue({ id: "reaction-1" }) },
    });
    await svc.react("author", "c1", "LIKE" as never);
    expect(xp.award).not.toHaveBeenCalled();
  });

  it("revokes COMMENT_REACTION_RECEIVED on unreact", async () => {
    const { svc, xp } = make({
      reaction: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reaction-1",
          comment: { targetType: "MEDIA", targetId: "m1" },
        }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
    });
    await svc.unreact("reactor", "c1");
    // The comment's author earned it, not the reactor.
    expect(xp.revokeBySource).toHaveBeenCalledWith(
      "author",
      "CommentReaction",
      ["reaction-1"],
    );
  });
});

describe("CommentService.listByAuthor", () => {
  it("limits the admin drawer to the default page size", async () => {
    const { svc, prisma } = make();
    await svc.listByAuthor("author");
    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: DEFAULT_PAGE_SIZE }),
    );
  });
});

describe("CommentService — realtime push", () => {
  it("notifies the target's thread when a comment is created", async () => {
    const { svc, events } = make({
      comment: {
        create: vi.fn().mockResolvedValue(commentRow({ id: "c1" })),
      },
    });
    await svc.create("author", {
      targetType: "MEDIA" as never,
      targetId: "m1",
      text: "this comment is long enough",
    });
    expect(events.emitToCommentsThread).toHaveBeenCalledWith(
      "MEDIA",
      "m1",
      "comment-changed",
    );
  });

  it("notifies the target's thread on react and unreact", async () => {
    const { svc, events } = make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "c1",
          deletedAt: null,
          authorId: "author",
          targetType: "MEDIA",
          targetId: "m1",
        }),
      },
      reaction: {
        upsert: vi.fn().mockResolvedValue({ id: "reaction-1" }),
        findUnique: vi.fn().mockResolvedValue({
          id: "reaction-1",
          comment: { targetType: "MEDIA", targetId: "m1" },
        }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    });

    await svc.react("reactor", "c1", "LIKE" as never);
    await svc.unreact("reactor", "c1");

    expect(events.emitToCommentsThread).toHaveBeenCalledWith(
      "MEDIA",
      "m1",
      "comment-changed",
    );
    expect(events.emitToCommentsThread).toHaveBeenCalledTimes(2);
  });
});

describe("CommentService — with Messages on", () => {
  beforeEach(() => {
    setStoredInstanceSettings({
      ...DEFAULT_INSTANCE_SETTINGS,
      socialEnabled: true,
      chatEnabled: true,
    });
  });

  afterEach(() => {
    setStoredInstanceSettings({ ...DEFAULT_INSTANCE_SETTINGS });
  });

  function replying() {
    return make({
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          id: "root1",
          authorId: "parentAuthor",
          parentId: null,
        }),
        create: vi
          .fn()
          .mockResolvedValue(
            commentRow({ id: "reply1", parentId: "root1", authorId: "viewer" }),
          ),
        findMany: vi
          .fn()
          .mockResolvedValue([
            { authorId: "viewer" },
            { authorId: "parentAuthor" },
          ]),
      },
    });
  }

  const reply = {
    targetType: "MEDIA" as never,
    targetId: "m1",
    parentId: "root1",
    text: "thanks",
  };

  it("still rings the bell for a reply, which the Œuvres tab counts too", async () => {
    const { svc, prisma, notifications } = replying();
    Object.assign(
      prisma.mediaItem,
      targetTable({
        ...TARGET_ROW,
        title: "Severance",
        externalIds: [{ source: "TMDB", externalId: "95396" }],
      }),
    );
    await svc.create("viewer", reply);

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "parentAuthor",
        type: "COMMENT_REPLY",
        data: expect.objectContaining({ workTitle: "Severance" }),
      }),
    );
  });

  it("keeps a comment tagged as spoiler out of the notification", async () => {
    const { svc, prisma, notifications } = replying();
    vi.mocked(prisma.comment.create).mockResolvedValue(
      commentRow({
        id: "reply1",
        parentId: "root1",
        authorId: "viewer",
        text: "he dies",
        spoilerTag: true,
      }) as never,
    );
    await svc.create("viewer", { ...reply, spoilerTag: true });

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "COMMENT_REPLY", body: null }),
    );
  });

  it("marks the discussion read for its author", async () => {
    const { svc, prisma } = replying();
    await svc.create("viewer", reply);

    expect(prisma.commentThreadRead.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_targetType_targetId: {
            userId: "viewer",
            targetType: "MEDIA",
            targetId: "m1",
          },
        },
      }),
    );
  });

  it("tells everyone else following the discussion that it moved", async () => {
    const { svc, prisma, events } = replying();
    (prisma.commentMention.findMany as Mock).mockResolvedValue([
      { userId: "mentioned" },
    ]);
    await svc.create("viewer", reply);

    const recipients = (events.emitToUser as Mock).mock.calls
      .filter(([, event]) => event === "chat-work-activity")
      .map(([userId]) => userId);
    expect(recipients.sort()).toEqual(["mentioned", "parentAuthor"]);
  });
});
