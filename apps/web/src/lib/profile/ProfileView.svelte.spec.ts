import type {
  AchievementDto,
  MyListDto,
  SocialProfileDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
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
    isAdmin: false,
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

function serve(isSelf: boolean, achievements: AchievementDto[] = []) {
  server.use(
    http.get(apiUrl("/achievements"), () => HttpResponse.json(achievements)),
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

describe("ProfileView", () => {
  it("puts what a domain holds and its figures on one row", async () => {
    serve(true);
    const user = userEvent.setup();
    renderWithQuery(ProfileView, { username: "lea" });

    const row = await screen.findByRole("link", {
      name: (name) => name.includes(m.common_Media()) && name.includes("38"),
    });
    expect(row.textContent).toContain("12");
    expect(row.getAttribute("href")).toBe("/app/media");
    // A private domain says so, and nothing else.
    expect(screen.getByText(m.common_private())).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.profile_figures_all_time() }),
    );
    expect(row.textContent).toContain("611");
    expect(row.textContent).toContain("12");
  });

  it("leads to the pages behind the level from one's own profile", async () => {
    serve(true);
    renderWithQuery(ProfileView, { username: "lea" });

    const level = await screen.findByRole("region", { name: m.common_level() });
    expect(
      within(level).getByText(m.gamification_streak_count_many({ days: 36 })),
    ).toBeTruthy();
    expect(
      within(level)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/app/achievements", "/app/leaderboard"]);
    // The address is in the settings, not on a page shown around.
    expect(screen.queryByText("lea@example.com")).toBe(null);
  });

  it("fills a free place with an achievement earned", async () => {
    const marathon: AchievementDto = {
      ...profile(true).equippedBadges[0],
      key: "marathon",
      family: "ritual",
      tierOf: null,
      tier: null,
      equipped: false,
    };
    const equipped: string[] = [];
    serve(true, [marathon]);
    server.use(
      http.post(apiUrl("/achievements/:key/equip"), ({ params }) => {
        equipped.push(String(params.key));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(ProfileView, { username: "lea" });

    // Two places are free, but only one achievement could go there.
    await user.click(
      await screen.findByRole("button", {
        name: m.gamification_showcase_pick(),
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: new RegExp(m.gamification_marathon_name()),
      }),
    );

    await waitFor(() => expect(equipped).toEqual(["marathon"]));
  });

  it("keeps someone else's profile to what they show", async () => {
    auth.user = { ...auth.user!, username: "sam" };
    serve(false);
    renderWithQuery(ProfileView, { username: "lea", publicView: true });

    const level = await screen.findByRole("region", { name: m.common_level() });
    expect(within(level).queryByRole("link")).toBe(null);
    expect(
      within(level).queryByRole("button", {
        name: m.gamification_showcase_pick(),
      }),
    ).toBe(null);
    expect(screen.queryByRole("button", { name: m.common_create() })).toBe(
      null,
    );
    // Their name is at the top: the activity doesn't repeat it.
    await screen.findByText("Hades");
    expect(screen.getAllByText("Léa")).toHaveLength(1);
  });
});
