import { ErrorCode } from "@loomkeep/shared/catalog";
import { NotificationType, ProfileAccess } from "@loomkeep/shared/enums";
import { vi, type Mock } from "vitest";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import { ActivityReactionService } from "./activity-reaction.service";
import type { ActivityService } from "./activity.service";
import type { BlockService } from "./block.service";

const AUTHOR = "author-1";
const VIEWER = "viewer-1";

const event = {
  id: "e1",
  userId: AUTHOR,
  type: "FINISHED",
  title: "Dune",
};

function user(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    username: id,
    displayName: id.toUpperCase(),
    profileAccess: ProfileAccess.PUBLIC,
    avatarUpdatedAt: null,
    ...over,
  };
}

function make(
  options: {
    visible?: typeof event | null;
    blocked?: boolean;
    existing?: { emote: string } | null;
    reactions?: { emote: string; user: ReturnType<typeof user> }[];
  } = {},
) {
  const prisma = {
    activityReaction: {
      findUnique: vi.fn().mockResolvedValue(options.existing ?? null),
      findMany: vi.fn().mockResolvedValue(options.reactions ?? []),
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ username: "author", locale: "fr" }),
    },
  } as unknown as PrismaService;
  const activity = {
    visibleEvent: vi
      .fn()
      .mockResolvedValue(
        options.visible === undefined ? event : options.visible,
      ),
  } as unknown as ActivityService;
  const blocks = {
    isBlockedEitherWay: vi.fn().mockResolvedValue(options.blocked ?? false),
    blockedEitherWayIds: vi.fn().mockResolvedValue(new Set(["blocked"])),
  } as unknown as BlockService;
  const notifications = {
    createOrGroup: vi.fn().mockResolvedValue(undefined),
  } as unknown as NotificationService;

  return {
    service: new ActivityReactionService(
      prisma,
      activity,
      blocks,
      notifications,
    ),
    prisma,
    notifications,
  };
}

describe("ActivityReactionService.react", () => {
  it("refuses a reaction to one's own activity", async () => {
    const { service } = make();

    await expect(service.react(AUTHOR, "e1", "LOVE")).rejects.toMatchObject({
      code: ErrorCode.SocialCannotReactSelf,
    });
  });

  it("answers not found for an activity the viewer may not see", async () => {
    const { service } = make({ visible: null });

    await expect(service.react(VIEWER, "e1", "LOVE")).rejects.toMatchObject({
      code: ErrorCode.SocialActivityNotFound,
    });
  });

  it("answers not found across a block", async () => {
    const { service, prisma } = make({ blocked: true });

    await expect(service.react(VIEWER, "e1", "LOVE")).rejects.toMatchObject({
      code: ErrorCode.SocialActivityNotFound,
    });
    expect(prisma.activityReaction.upsert).not.toHaveBeenCalled();
  });

  it("tells the author of a new reaction, grouped per activity", async () => {
    const { service, prisma, notifications } = make({
      reactions: [
        { emote: "LOVE", user: user(VIEWER) },
        { emote: "WOW", user: user("karim") },
        { emote: "LOVE", user: user("julie") },
      ],
    });

    await service.react(VIEWER, "e1", "LOVE");

    expect(prisma.activityReaction.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { eventId: "e1", userId: VIEWER, emote: "LOVE" },
      }),
    );
    const [input] = (notifications.createOrGroup as Mock).mock.calls[0];
    expect(input).toMatchObject({
      userId: AUTHOR,
      type: NotificationType.ACTIVITY_REACTION,
      dedupeKey: "activity-reactions:e1",
      title: "VIEWER-1",
      data: {
        actorUsername: VIEWER,
        total: 3,
        emotes: { LOVE: 2, WOW: 1 },
        workTitle: "Dune",
        reactors: [
          { username: VIEWER, displayName: "VIEWER-1" },
          { username: "karim", displayName: "KARIM" },
        ],
      },
    });
  });

  it("changes a reaction without telling anyone", async () => {
    const { service, prisma, notifications } = make({
      existing: { emote: "LIKE" },
    });

    await service.react(VIEWER, "e1", "LOVE");

    expect(prisma.activityReaction.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { emote: "LOVE" } }),
    );
    expect(notifications.createOrGroup).not.toHaveBeenCalled();
  });

  it("masks a Figurant reacting, in the author's notification too", async () => {
    const { service, notifications } = make({
      reactions: [
        {
          emote: "LOVE",
          user: user(VIEWER, { profileAccess: ProfileAccess.GHOST }),
        },
      ],
    });

    await service.react(VIEWER, "e1", "LOVE");

    const [input] = (notifications.createOrGroup as Mock).mock.calls[0];
    expect(input.data.actorUsername).toBe("");
    expect(input.title).toMatch(/^Figurant/);
  });
});

describe("ActivityReactionService regrouping and taking back", () => {
  it("rewords an unread entry from the whole tally", async () => {
    const { service, notifications } = make({
      reactions: [
        { emote: "LOVE", user: user(VIEWER) },
        { emote: "WOW", user: user("karim") },
      ],
    });

    await service.react(VIEWER, "e1", "LOVE");

    const [, regroup] = (notifications.createOrGroup as Mock).mock.calls[0];
    expect(regroup(5)).toMatchObject({
      body: expect.stringContaining("2"),
      data: expect.objectContaining({ total: 2 }),
    });
  });

  it("takes back only the viewer's own reaction", async () => {
    const { service, prisma } = make();

    await service.unreact(VIEWER, "e1");

    expect(prisma.activityReaction.deleteMany).toHaveBeenCalledWith({
      where: { eventId: "e1", userId: VIEWER },
    });
  });
});

describe("ActivityReactionService.reactors", () => {
  it("leaves out members blocked either way", async () => {
    const { service } = make({
      reactions: [
        { emote: "LOVE", user: user("julie") },
        { emote: "WOW", user: user("blocked") },
      ],
    });

    const reactors = await service.reactors(VIEWER, "e1");

    expect(reactors.map((r) => r.user.username)).toEqual(["julie"]);
  });
});
