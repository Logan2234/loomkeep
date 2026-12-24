import type {
  MyListDto,
  SocialProfileDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ProfileView from "./ProfileView.svelte";

const profile = (isSelf: boolean) =>
  ({
    id: "u1",
    username: "lea",
    displayName: "Léa",
    avatarUrl: null,
    bio: null,
    profileAccess: "PUBLIC",
    createdAt: "2025-03-04T10:00:00Z",
    followerCount: 3,
    followingCount: 4,
    relationship: {
      isSelf,
      following: false,
      requested: false,
      followsYou: false,
      isFriend: false,
      blocking: false,
    },
    domains: [
      { domain: "MEDIA", visible: true, count: 12, favorites: 2 },
      { domain: "BOOKS", visible: false, count: 0, favorites: 0 },
    ],
    activityStats: {
      visible: true,
      streakDays: 36,
      streakSecuredToday: true,
      week: [],
    },
    xp: 0,
    equippedBadges: [
      {
        key: "cinephile_silver",
        family: "volume",
        tierOf: "cinephile",
        tier: "silver",
        xpAward: 50,
        secret: false,
        unlocked: true,
        unlockedAt: null,
        progress: null,
        equipped: true,
        rarity: null,
      },
    ],
    reviewsCount: 2,
    commentsCount: 0,
    listsCount: 1,
    locked: false,
  }) satisfies SocialProfileDto;

const LIST = {
  id: "l1",
  title: "Sci-fi",
  kind: "COLLECTION",
  visibility: "PUBLIC",
  itemCount: 9,
  previewImageUrls: [],
  role: "OWNER",
} as unknown as MyListDto;

const EVENT = {
  id: "e1",
  type: "FINISHED",
  domain: "GAMES",
  targetType: "GAME",
  level: "WORK",
  title: "Hades",
  imageUrl: null,
  href: null,
  data: {},
  createdAt: "2026-11-01T10:00:00Z",
  actor: { username: "lea", displayName: "Léa", avatarUrl: null },
  count: 1,
  reactions: {
    eventId: "e1",
    canReact: false,
    canReply: false,
    mine: null,
    counts: [],
  },
};

function serve(isSelf: boolean) {
  server.use(
    http.get(apiUrl("/ee/status"), () => HttpResponse.json({ locked: false })),
    http.get(apiUrl("/social/users/lea"), () =>
      HttpResponse.json(profile(isSelf)),
    ),
    http.get(apiUrl("/lists/user/lea"), () => HttpResponse.json([LIST])),
    http.get(apiUrl("/reviews/me"), () => HttpResponse.json([])),
    http.get(apiUrl("/stats/profiles/lea/figures"), () =>
      HttpResponse.json({
        thisYear: {
          year: 2026,
          video: { movies: 38, episodes: 412, minutes: 600 },
        },
        allTime: { video: { movies: 611, episodes: 8204, minutes: 6000 } },
      }),
    ),
    http.get(apiUrl("/social/users/lea/activity"), () =>
      HttpResponse.json({ items: [EVENT], total: 1, page: 1, hasMore: false }),
    ),
  );
}

beforeEach(() => {
  appConfig.socialEnabled = true;
  appConfig.gamificationEnabled = true;
  auth.user = {
    id: "u1",
    username: "lea",
    email: "lea@example.com",
    enabledDomains: ["MEDIA", "BOOKS"],
    domainOrder: [],
  } as unknown as UserDto;
});

afterEach(() => {
  auth.user = null;
});

describe("ProfileView", () => {
  // Alone at first, the create tile stayed in view once the lists came in
  // before it: the strip opened at its end.
  it("waits for the lists before showing their section", async () => {
    serve(true);
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get(apiUrl("/lists/user/lea"), async () => {
        await answered;
        return HttpResponse.json([LIST]);
      }),
    );
    renderWithQuery(ProfileView, { username: "lea" });

    await screen.findByRole("heading", { name: "Léa" });
    expect(screen.queryByRole("button", { name: m.common_create() })).toBe(
      null,
    );

    answer();
    expect(
      await screen.findByRole("button", { name: m.common_create() }),
    ).toBeTruthy();
  });
});
