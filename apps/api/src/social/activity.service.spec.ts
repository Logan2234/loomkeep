import { ProfileAccess, VisibilityAudience } from "@loomkeep/shared/enums";
import { vi, type Mock } from "vitest";
import { parsePageQuery } from "../common/pagination.util";
import type { PrismaService } from "../prisma/prisma.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { ActivityService } from "./activity.service";
import type { VisibilityService } from "./visibility.service";
import type { ViewerRelation } from "./visibility.util";

const ACTOR = "actor-1";
const VIEWER = "viewer-1";
const FIRST_PAGE = parsePageQuery("1", "30", 30);

function relation(over: Partial<ViewerRelation> = {}): ViewerRelation {
  return {
    isSelf: false,
    following: true,
    requested: false,
    followsYou: true,
    isFriend: true,
    blocking: false,
    blockedByTarget: false,
    isAdmin: false,
    ...over,
  };
}

function eventRow(over: Record<string, unknown> = {}) {
  return {
    id: "e1",
    userId: ACTOR,
    type: "PROGRESS",
    domain: "MEDIA",
    targetType: "MEDIA",
    targetId: "m1",
    level: "WORK",
    homeFeed: true,
    title: "Une série",
    imageUrl: null,
    href: "/app/media/series/m1",
    data: {},
    createdAt: new Date("2026-09-01T10:00:00Z"),
    ...over,
  };
}

function make(
  options: {
    events?: unknown[];
    follows?: { followeeId: string }[];
    audience?: VisibilityAudience;
    relation?: ViewerRelation;
    actorAccess?: ProfileAccess;
    enabledDomains?: string[];
    reactions?: { eventId: string; userId: string; emote: string }[];
  } = {},
) {
  const prisma = {
    activityEvent: {
      findMany: vi.fn().mockResolvedValue(options.events ?? []),
      create: vi.fn().mockResolvedValue({}),
    },
    follow: { findMany: vi.fn().mockResolvedValue(options.follows ?? []) },
    activityReaction: {
      groupBy: vi.fn(
        async ({ where }: { where: { eventId: { in: string[] } } }) => {
          const counts = new Map<
            string,
            { eventId: string; emote: string; _count: { _all: number } }
          >();

          for (const r of options.reactions ?? []) {
            if (!where.eventId.in.includes(r.eventId)) continue;
            const key = `${r.eventId}:${r.emote}`;
            const row = counts.get(key) ?? {
              eventId: r.eventId,
              emote: r.emote,
              _count: { _all: 0 },
            };
            row._count._all += 1;
            counts.set(key, row);
          }

          return [...counts.values()];
        },
      ),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { eventId: { in: string[] }; userId: string };
        }) =>
          (options.reactions ?? []).filter(
            (r) =>
              where.eventId.in.includes(r.eventId) && r.userId === where.userId,
          ),
      ),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: ACTOR,
        profileAccess: options.actorAccess ?? ProfileAccess.PUBLIC,
      }),
      findMany: vi.fn().mockResolvedValue([
        {
          id: ACTOR,
          username: "acteur",
          displayName: "Acteur",
          avatarUpdatedAt: null,
        },
      ]),
    },
    list: { findMany: vi.fn().mockResolvedValue([]) },
    review: { findMany: vi.fn().mockResolvedValue([]) },
    mediaItem: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  const visibility = {
    getRelation: vi.fn().mockResolvedValue(options.relation ?? relation()),
    getSettingsMap: vi.fn().mockResolvedValue(new Map()),
    audienceFor: vi
      .fn()
      .mockReturnValue(options.audience ?? VisibilityAudience.PUBLIC),
  } as unknown as VisibilityService;

  const domainGate = {
    getEnabledDomains: vi
      .fn()
      .mockResolvedValue(options.enabledDomains ?? ["MEDIA", "BOOKS"]),
  } as unknown as DomainGateService;

  return {
    service: new ActivityService(prisma, visibility, domainGate),
    prisma,
    visibility,
  };
}

function feedDomains(prisma: PrismaService): unknown {
  return (prisma.activityEvent.findMany as Mock).mock.calls[0][0].where.domain;
}

describe("ActivityService.emit", () => {
  it("never lets a feed-write failure escape into the user's action", async () => {
    // emit() is fire-and-forget from every caller: marking an episode watched
    // must not fail because the feed row couldn't be written.
    const { service, prisma } = make();
    vi.spyOn(service["logger"], "error").mockImplementation(() => undefined);
    (prisma.mediaItem.findMany as Mock).mockRejectedValue(new Error("boom"));

    await expect(
      service.emit({
        userId: ACTOR,
        type: "PROGRESS",
        domain: "MEDIA",
        targetType: "MEDIA",
        targetId: "m1",
      }),
    ).resolves.toBeUndefined();

    expect(prisma.activityEvent.create).not.toHaveBeenCalled();
  });

  it("writes nothing when the target has no resolvable snapshot", async () => {
    // A feed row with no title or link would render as an empty card.
    const { service, prisma } = make();

    await service.emit({
      userId: ACTOR,
      type: "PROGRESS",
      domain: "MEDIA",
      targetType: "MEDIA",
      targetId: "gone",
    });

    expect(prisma.activityEvent.create).not.toHaveBeenCalled();
  });
});

describe("ActivityService.homeFeed", () => {
  it("returns an empty feed without querying events when nobody is followed", async () => {
    const { service, prisma } = make({ follows: [] });

    const feed = await service.homeFeed(VIEWER, FIRST_PAGE);

    expect(feed).toEqual({ items: [], hasMore: false });
    expect(prisma.activityEvent.findMany).not.toHaveBeenCalled();
  });

  it("reads only homeFeed milestones, and only from followed users", async () => {
    const { service, prisma } = make({ follows: [{ followeeId: ACTOR }] });

    await service.homeFeed(VIEWER, FIRST_PAGE);

    expect(
      (prisma.activityEvent.findMany as Mock).mock.calls[0][0].where,
    ).toMatchObject({ userId: { in: [ACTOR] }, homeFeed: true });
  });

  it("leaves out the domains the viewer has turned off", async () => {
    // A reader who switched Games off doesn't want a friend's playthroughs
    // back in through the feed.
    const { service, prisma } = make({
      follows: [{ followeeId: ACTOR }],
      enabledDomains: ["MEDIA", "BOOKS"],
    });

    await service.homeFeed(VIEWER, FIRST_PAGE);

    expect(feedDomains(prisma)).toEqual({ in: ["MEDIA", "BOOKS", "LISTS"] });
  });

  it("narrows to the one domain asked for", async () => {
    const { service, prisma } = make({
      follows: [{ followeeId: ACTOR }],
      enabledDomains: ["MEDIA", "BOOKS"],
    });

    await service.homeFeed(VIEWER, parsePageQuery("1", "30", 30), "BOOKS");

    expect(feedDomains(prisma)).toEqual({ in: ["BOOKS"] });
  });

  it("returns nothing for a domain the viewer has turned off", async () => {
    // A stale ?domain= link must not reopen a domain the viewer closed.
    const { service, prisma } = make({
      follows: [{ followeeId: ACTOR }],
      enabledDomains: ["MEDIA"],
    });

    const feed = await service.homeFeed(
      VIEWER,
      parsePageQuery("1", "30", 30),
      "GAMES",
    );

    expect(feed).toEqual({ items: [], hasMore: false });
    expect(prisma.activityEvent.findMany).not.toHaveBeenCalled();
  });
});

describe("ActivityService feed pagination", () => {
  it("keeps paging when a page holds an event the viewer can't see", async () => {
    // The page is cut from raw events, so whether more follow must be read
    // there too. Reading it after the visibility filter ended the feed as
    // soon as one hidden event landed on a page.
    const { service } = make({
      follows: [{ followeeId: ACTOR }],
      events: [
        eventRow({ id: "e1", targetId: "m1" }),
        // A list event whose list is gone: never visible.
        eventRow({
          id: "e2",
          type: "LIST_SHARED",
          domain: "LISTS",
          targetType: "LIST",
          targetId: "gone",
        }),
        eventRow({ id: "e3", targetId: "m3" }),
      ],
    });

    const feed = await service.homeFeed(VIEWER, parsePageQuery("1", "2", 30));

    expect(feed.hasMore).toBe(true);
    // Only the page's own raw window is shown: e3 belongs to the next page.
    expect(feed.items.map((i) => i.id)).toEqual(["e1"]);
  });
});

describe("ActivityService feed building", () => {
  const target = { id: ACTOR, profileAccess: ProfileAccess.PUBLIC };

  it("collapses a binge into one entry carrying its count", async () => {
    const { service } = make({
      events: [
        eventRow({ id: "e1" }),
        eventRow({ id: "e2" }),
        eventRow({ id: "e3" }),
      ],
    });

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toHaveLength(1);
    expect(feed.items[0].count).toBe(3);
  });

  it("anchors a binge's reactions on its oldest event, which outlives the next episode", async () => {
    const reactions = [
      { eventId: "e3", userId: VIEWER, emote: "LOVE" },
      { eventId: "e3", userId: "someone", emote: "LOVE" },
      { eventId: "e3", userId: "other", emote: "WOW" },
    ];
    const before = make({
      events: [eventRow({ id: "e2" }), eventRow({ id: "e3" })],
      reactions,
    });
    const after = make({
      events: [
        eventRow({ id: "e1" }),
        eventRow({ id: "e2" }),
        eventRow({ id: "e3" }),
      ],
      reactions,
    });

    const [was, now] = await Promise.all([
      before.service.profileTimeline(VIEWER, target, FIRST_PAGE),
      after.service.profileTimeline(VIEWER, target, FIRST_PAGE),
    ]);

    for (const feed of [was, now]) {
      expect(feed.items[0].reactions).toMatchObject({
        eventId: "e3",
        counts: [
          { emote: "LOVE", count: 2 },
          { emote: "WOW", count: 1 },
        ],
        mine: "LOVE",
        canReact: true,
      });
    }
  });

  it("lets the viewer see reactions on their own activity, never add one", async () => {
    const { service } = make({
      events: [eventRow({ userId: VIEWER })],
      relation: relation({ isSelf: true }),
    });

    const feed = await service.profileTimeline(
      VIEWER,
      {
        id: VIEWER,
        profileAccess: ProfileAccess.PUBLIC,
      },
      FIRST_PAGE,
    );

    expect(feed.items[0].reactions).toMatchObject({
      canReact: false,
      canReply: false,
    });
  });

  it("keeps events on different targets apart", async () => {
    const { service } = make({
      events: [eventRow({ id: "e1" }), eventRow({ id: "e2", targetId: "m2" })],
    });

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toHaveLength(2);
    expect(feed.items.map((i) => i.count)).toEqual([1, 1]);
  });

  it("drops every event of an actor the viewer may not see", async () => {
    // The facet gate is the whole point of this path: a private actor's
    // activity must not leak through the feed.
    const { service } = make({
      events: [eventRow()],
      audience: VisibilityAudience.FRIENDS,
      relation: relation({
        following: false,
        followsYou: false,
        isFriend: false,
      }),
    });

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("leaves out the domains the viewer has turned off", async () => {
    // Same rule as the home feed: a profile's timeline doesn't bring back a
    // domain the viewer closed — their own profile included.
    const { service, prisma } = make({ enabledDomains: ["MEDIA", "BOOKS"] });

    await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feedDomains(prisma)).toEqual({ in: ["MEDIA", "BOOKS", "LISTS"] });
  });

  it("hydrates the actor onto each entry", async () => {
    const { service } = make({ events: [eventRow()] });

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items[0].actor).toEqual({
      username: "acteur",
      displayName: "Acteur",
      avatarUrl: null,
    });
  });

  it("reports hasMore from the row the page overshoots by", async () => {
    const { service } = make({
      events: [
        eventRow({ id: "e1", targetId: "m1" }),
        eventRow({ id: "e2", targetId: "m2" }),
      ],
    });

    const feed = await service.profileTimeline(
      VIEWER,
      target,
      parsePageQuery("1", "1", 30),
    );

    expect(feed.hasMore).toBe(true);
    expect(feed.items).toHaveLength(1);
  });
});

describe("ActivityService list events", () => {
  const OWNER = "owner-1";
  const EDITOR = ACTOR;
  const target = { id: EDITOR, profileAccess: ProfileAccess.PUBLIC };
  const stranger = relation({
    following: false,
    followsYou: false,
    isFriend: false,
  });

  function listEvent(actorId = EDITOR) {
    return eventRow({
      userId: actorId,
      type: "LIST_ITEM_ADDED",
      domain: "LISTS",
      targetType: "LIST",
      targetId: "l1",
      homeFeed: false,
    });
  }

  // The viewer's relation differs per user here — to the editor who acted
  // and to the owner whose list it is — which the shared `make` can't say.
  function withList(
    list: {
      visibility: "PRIVATE" | "FRIENDS" | "PUBLIC";
      ownerAccess?: ProfileAccess;
      viewerIsMember?: boolean;
    },
    relations: Record<string, ViewerRelation>,
    actorId = EDITOR,
  ) {
    const built = make({ events: [listEvent(actorId)] });
    (built.prisma.list.findMany as Mock).mockResolvedValue([
      {
        id: "l1",
        visibility: list.visibility,
        user: {
          id: OWNER,
          profileAccess: list.ownerAccess ?? ProfileAccess.PUBLIC,
        },
        members: list.viewerIsMember ? [{ userId: VIEWER }] : [],
      },
    ]);
    (built.prisma.user.findUnique as Mock).mockResolvedValue({
      id: actorId,
      profileAccess: ProfileAccess.PUBLIC,
    });
    (built.visibility.getRelation as Mock).mockImplementation(
      (_viewer: string, user: { id: string }) => {
        const found = relations[user.id];
        if (!found) throw new Error(`No relation stubbed for ${user.id}`);
        return Promise.resolve(found);
      },
    );
    return built;
  }

  it("keeps an owner's private list out of a friend's view", async () => {
    const { service } = withList(
      { visibility: "PRIVATE" },
      { [OWNER]: relation() },
      OWNER,
    );

    const feed = await service.profileTimeline(
      VIEWER,
      {
        id: OWNER,
        profileAccess: ProfileAccess.PUBLIC,
      },
      FIRST_PAGE,
    );

    expect(feed.items).toEqual([]);
  });

  it("shows the owner their own private list's activity", async () => {
    const { service } = withList(
      { visibility: "PRIVATE" },
      { [OWNER]: relation({ isSelf: true }) },
      OWNER,
    );

    const feed = await service.profileTimeline(
      VIEWER,
      {
        id: OWNER,
        profileAccess: ProfileAccess.PUBLIC,
      },
      FIRST_PAGE,
    );

    expect(feed.items).toHaveLength(1);
  });

  it("reads an editor's event against the owner, not the editor", async () => {
    // A friend of the editor who isn't the owner's friend must not learn
    // the FRIENDS list exists through the editor's profile.
    const { service } = withList(
      { visibility: "FRIENDS" },
      { [EDITOR]: relation(), [OWNER]: stranger },
    );

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("caps a public list at its owner's private profile", async () => {
    const { service } = withList(
      { visibility: "PUBLIC", ownerAccess: ProfileAccess.PRIVATE },
      { [EDITOR]: relation(), [OWNER]: stranger },
    );

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("hides an editor's event from someone the owner blocked", async () => {
    const { service } = withList(
      { visibility: "PUBLIC" },
      {
        [EDITOR]: relation(),
        [OWNER]: relation({ ...stranger, blockedByTarget: true }),
      },
    );

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("shows an editor's event on a list the viewer can reach", async () => {
    const { service } = withList(
      { visibility: "FRIENDS" },
      { [EDITOR]: relation(), [OWNER]: relation() },
    );

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toHaveLength(1);
  });

  it("opens a private list's activity to the viewer editing it", async () => {
    const { service } = withList(
      { visibility: "PRIVATE", viewerIsMember: true },
      { [EDITOR]: relation(), [OWNER]: relation() },
    );

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toHaveLength(1);
  });
});

describe("ActivityService review events", () => {
  const target = { id: ACTOR, profileAccess: ProfileAccess.PUBLIC };
  const stranger = relation({
    following: false,
    followsYou: false,
    isFriend: false,
  });

  function reviewEvent(over: Record<string, unknown> = {}) {
    return eventRow({
      type: "REVIEWED",
      data: { rating: 8 },
      sourceType: "Review",
      sourceId: "r1",
      ...over,
    });
  }

  it("keeps a friends-only review's rating from a stranger", async () => {
    // The Activité facet is public, but the review itself isn't.
    const { service, prisma } = make({
      events: [reviewEvent()],
      relation: stranger,
    });
    (prisma.review.findMany as Mock).mockResolvedValue([
      { id: "r1", visibility: "FRIENDS" },
    ]);

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("shows a public review's rating to a stranger", async () => {
    const { service, prisma } = make({
      events: [reviewEvent()],
      relation: stranger,
    });
    (prisma.review.findMany as Mock).mockResolvedValue([
      { id: "r1", visibility: "PUBLIC" },
    ]);

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toHaveLength(1);
  });

  it("drops the events of a deleted review", async () => {
    const { service } = make({ events: [reviewEvent()] });

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
  });

  it("matches an event older than the review link on the work", async () => {
    const { service, prisma } = make({
      events: [reviewEvent({ sourceType: null, sourceId: null })],
      relation: stranger,
    });
    (prisma.review.findMany as Mock).mockResolvedValue([
      {
        userId: ACTOR,
        targetType: "MEDIA",
        targetId: "m1",
        visibility: "FRIENDS",
      },
    ]);

    const feed = await service.profileTimeline(VIEWER, target, FIRST_PAGE);

    expect(feed.items).toEqual([]);
    expect(prisma.review.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ userId: ACTOR, targetType: "MEDIA", targetId: "m1" }],
        },
      }),
    );
  });
});
