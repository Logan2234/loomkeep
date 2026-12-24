import type {
  ActivityEventDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import FeedPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

afterEach(() => {
  auth.user = null;
  applyUiVersion(false);
});

it("shows enabled planned tabs in domain order without making them selectable", async () => {
  auth.user = {
    enabledDomains: ["MEDIA", "GAMES", "BOARDGAMES"],
    domainOrder: ["BOARDGAMES", "GAMES", "MEDIA"],
  } as UserDto;
  server.use(
    http.get(apiUrl("/social/feed"), () =>
      HttpResponse.json({ items: [], hasMore: false }),
    ),
  );
  const { client } = renderWithQuery(FeedPage, {});
  expect(
    screen.getAllByRole("tab").map((tab) => tab.textContent?.trim()),
  ).toEqual([
    m.common_all(),
    m.common_Boardgames(),
    m.common_Games(),
    m.common_Media(),
  ]);
  expect(
    (
      screen.getByRole("tab", {
        name: m.common_Boardgames(),
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(screen.queryByRole("tab", { name: m.common_Podcasts() })).toBeNull();
  await waitFor(() => expect(client.isFetching()).toBe(0));
});

const activity = (
  id: string,
  daysAgo: number,
  over: Partial<ActivityEventDto> = {},
): ActivityEventDto => ({
  id,
  type: "PROGRESS",
  domain: "MEDIA",
  targetType: "MEDIA",
  level: "EPISODE",
  title: `Work ${id}`,
  imageUrl: null,
  href: "/app/media/series/1",
  data: {},
  createdAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  actor: { username: "emma", displayName: "Emma", avatarUrl: null },
  count: 1,
  reactions: {
    eventId: id,
    canReact: false,
    canReply: false,
    mine: null,
    counts: [],
  },
  ...over,
});

it("files the V2's feed by day, the suggestions after the third activity's", async () => {
  applyUiVersion(true);
  auth.user = { enabledDomains: ["MEDIA", "GAMES"] } as UserDto;
  server.use(
    http.get(apiUrl("/social/feed"), () =>
      HttpResponse.json({
        items: [
          activity("a", 0, { type: "REVIEWED", data: { rating: 9.5 } }),
          activity("b", 0, { count: 4 }),
          activity("c", 3),
          activity("d", 60),
        ],
        hasMore: false,
      }),
    ),
    http.get(apiUrl("/social/members/suggestions"), () =>
      HttpResponse.json({
        followers: [],
        friendsOfFriends: [
          {
            id: "s",
            username: "sarah",
            displayName: "Sarah",
            avatarUrl: null,
            mutualCount: 0,
            mutualNames: [],
          },
        ],
      }),
    ),
  );
  renderWithQuery(FeedPage, {});

  await screen.findByRole("heading", { name: m.members_you_may_know() });
  expect(
    screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent?.trim()),
  ).toEqual([
    m.common_today(),
    m.notif_day_week(),
    m.members_you_may_know(),
    m.notif_day_older(),
  ]);
  expect(screen.getByText("9.5")).toBeTruthy();
  expect(
    screen.getByText(m.activity_progress_count({ count: 4 })),
  ).toBeTruthy();
});
