import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import type { StatsDomain } from "@loomkeep/shared/contracts";
import { screen, within } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import StatsPage from "./+page.svelte";

const { license } = vi.hoisted(() => ({ license: { locked: true } }));
vi.mock("#lib/ee/license.svelte.js", () => ({ useEeLock: () => license }));
vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const breakdown = (domain: StatsDomain, done: number) => ({
  domain,
  total: done + 3,
  byStatus: [
    { bucket: "PLANNED", count: 3 },
    { bucket: "DONE", count: done },
  ],
});
const BREAKDOWNS = [breakdown("GAMES", 1), breakdown("BOOKS", 26)];

beforeEach(() => {
  applyUiVersion(true);
  auth.user = { enabledDomains: ["GAMES", "BOOKS"] } as UserDto;
  server.use(
    http.get(apiUrl("/stats/overview"), ({ request }) => {
      const domain = new URL(request.url).searchParams.get("domain");
      return HttpResponse.json({
        domain,
        breakdowns: BREAKDOWNS.filter(
          (b) => domain === "ALL" || b.domain === domain,
        ),
        total: 33,
        favorites: 0,
        completionRate: 0.6,
        abandonRate: 0,
        ratedCount: 4,
        ratingRate: 0.2,
        averageRating: 8,
        ratingDistribution: [
          { rating: 8, count: 3 },
          { rating: 9, count: 1 },
        ],
        decades: [],
        possession: {
          sufficientData: false,
          renseignedRatio: 0,
          byStatus: [],
        },
      });
    }),
    http.get(apiUrl("/stats/pile"), () => HttpResponse.json([])),
    http.get(apiUrl("/stats/games"), () =>
      HttpResponse.json({
        totalPlaytimeMinutes: 29_640,
        avgPlaytimePerCompletedMinutes: null,
        neverLaunchedCount: 7,
        pausedInProgressCount: 0,
        replaysCount: 0,
        topGamesByPlaytime: [],
        topPlatforms: [],
        topGenres: [],
        avgRatingByPlatform: [],
        avgRatingByGenre: [],
      }),
    ),
    http.get(apiUrl("/stats/books"), () =>
      HttpResponse.json({
        pagesRead: 11_840,
        avgPagesPerRead: 412,
        longestBook: null,
        shortestBook: null,
        topAuthorsByPages: [{ author: "Frank Herbert", pages: 2604 }],
        distinctAuthorsCount: 1,
        rereadsCount: 3,
        pausedInProgressCount: 0,
      }),
    ),
  );
});

afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
  license.locked = true;
});

it("sums the domains up, each leading to its own tab", async () => {
  visit("/app/stats");
  renderWithQuery(StatsPage, {});

  const books = await screen.findByRole("link", { name: /11,840/ });
  expect(books.getAttribute("href")).toBe("/app/stats?domain=BOOKS");
  expect(
    within(books).getByText(
      m.stats_card_done_many({
        entries: m.book_library_count_many({ count: 26 }),
      }),
    ),
  ).toBeTruthy();
  expect(await screen.findByText("494 h")).toBeTruthy();
  // The detail stays in the domain's tab.
  expect(screen.queryByText(m.book_rereads())).toBeNull();
});

it("keeps a domain's rankings from an account that can't see them", async () => {
  visit("/app/stats?domain=BOOKS");
  renderWithQuery(StatsPage, {});

  expect(await screen.findByText(m.book_rereads())).toBeTruthy();
  expect(screen.queryByText("Frank Herbert")).toBeNull();
  expect(screen.queryByText(m.stats_your_ratings())).toBeNull();
  expect(screen.getByText(m.stats_premium_block())).toBeTruthy();
});

it("names each bar of the ratings, which opens its works", async () => {
  license.locked = false;
  visit("/app/stats?domain=BOOKS");
  server.use(
    http.get(apiUrl("/stats/works/by-rating"), () => HttpResponse.json([])),
  );
  renderWithQuery(StatsPage, {});

  expect(await screen.findByText("Frank Herbert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "8: 3" })).toBeTruthy();
  expect(screen.queryByText(m.stats_premium_block())).toBeNull();
});
