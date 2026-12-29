import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import type { StatsDomain } from "@loomkeep/shared/contracts";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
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
const BREAKDOWNS = [
  breakdown("MEDIA", 84),
  breakdown("GAMES", 1),
  breakdown("BOOKS", 26),
  breakdown("MUSIC", 47),
];

const month = (at: string, count: number) => ({ month: at, count });

beforeEach(() => {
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
    http.get(apiUrl("/stats/year"), () => HttpResponse.json([])),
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
  auth.user = null;
  license.locked = true;
  appConfig.socialEnabled = false;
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

it("draws the year of the tab's own domain, unless nothing is dated", async () => {
  license.locked = false;
  server.use(
    http.get(apiUrl("/stats/year"), ({ request }) => {
      const domain = new URL(request.url).searchParams.get("domain");
      return HttpResponse.json([
        { date: "2026-12-24", count: domain === "BOOKS" ? 2 : 0 },
      ]);
    }),
  );
  visit("/app/stats?domain=BOOKS");
  const { unmount } = renderWithQuery(StatsPage, {});
  expect(await screen.findByText(m.stats_year())).toBeTruthy();
  unmount();

  visit("/app/stats?domain=GAMES");
  renderWithQuery(StatsPage, {});
  expect(await screen.findByText(m.stats_games_replays())).toBeTruthy();
  expect(screen.queryByText(m.stats_year())).toBeNull();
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

it("counts a podcast's listens, and says when some have no length", async () => {
  license.locked = false;
  auth.user = { enabledDomains: ["PODCASTS"] } as UserDto;
  server.use(
    http.get(apiUrl("/stats/podcasts"), () =>
      HttpResponse.json({
        episodesListened: 40,
        listenDurationMin: 1500,
        timedListens: 36,
        listensByMonth: [month("2026-12", 9)],
        topShows: [
          { title: "Radiolab", durationMin: 1500, episodes: 36 },
          { title: "Untimed", durationMin: 0, episodes: 4 },
        ],
        topGenres: [
          { label: "Society & Culture", durationMin: 1500, episodes: 36 },
        ],
        topAuthors: [{ label: "WNYC", durationMin: 1500, episodes: 36 }],
        releaseListening: { medianHours: 52, withinWeekShare: 0.64 },
        pausedCount: 0,
        ghostCount: 1,
      }),
    ),
    http.get(apiUrl("/stats/podcasts/temporal"), () =>
      HttpResponse.json({
        byWeekday: [{ weekday: 1, count: 9 }],
        byHour: [{ hour: 8, count: 9 }],
      }),
    ),
    http.get(apiUrl("/stats/podcasts/shows"), ({ request }) =>
      HttpResponse.json([
        {
          domain: "PODCASTS",
          title: new URL(request.url).searchParams.get("kind"),
          imageUrl: null,
          rating: null,
          href: "/app/podcasts/x",
        },
      ]),
    ),
  );
  visit("/app/stats?domain=PODCASTS");
  renderWithQuery(StatsPage, {});

  expect(
    await screen.findByText(m.stats_podcasts_coverage({ pct: 90 })),
  ).toBeTruthy();
  expect(screen.getByText("Radiolab")).toBeTruthy();
  expect(screen.getByText(m.home_episodes_many({ count: 4 }))).toBeTruthy();
  expect(screen.getByText(m.work_genre_society_culture())).toBeTruthy();
  expect(screen.getByText("WNYC")).toBeTruthy();
  expect(await screen.findByText(m.stats_when_you_listen())).toBeTruthy();
  expect(screen.getByText("64%")).toBeTruthy();
  // The dormant one, by name; none is on pause.
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: m.common_see() }));
  expect(await screen.findByRole("link", { name: /GHOST/ })).toBeTruthy();
  // Nothing a podcast doesn't have.
  expect(screen.queryByText(m.stats_decade())).toBeNull();
  expect(screen.queryByText(m.stats_how_you_have_them())).toBeNull();
});

it("starts the week on Monday, and narrows only when one watches", async () => {
  license.locked = false;
  auth.user = { enabledDomains: ["MEDIA"] } as UserDto;
  const periods: (string | null)[] = [];
  server.use(
    http.get(apiUrl("/stats/video"), () =>
      HttpResponse.json({
        totalMinutes: 41_280,
        episodesWatched: 612,
        seasonsCompleted: 47,
        typeSplit: [
          { type: "SERIES", count: 52, minutes: 24_000 },
          { type: "MOVIE", count: 71, minutes: 9000 },
        ],
        avgEpisodeRuntimeMin: 44,
        longestFilm: { title: "Dune", minutes: 155, href: "/x" },
        shortestFilm: null,
        genres: [{ genre: "Drama", count: 184 }],
        pausedCount: 4,
        ghostCount: 0,
        longestBingeCount: 11,
        moviesRewatchedCount: 8,
        countries: [],
      }),
    ),
    http.get(apiUrl("/stats/video/temporal"), ({ request }) => {
      periods.push(new URL(request.url).searchParams.get("period"));
      return HttpResponse.json({
        byWeekday: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          weekday,
          count: weekday * 10,
        })),
        byHour: [{ hour: 21, count: 92 }],
        monthlyMinutes: [{ month: "2026-12", minutes: 4080 }],
        yearlyMinutes: [],
        mostActiveYear: 2026,
      });
    }),
  );
  visit("/app/stats?domain=MEDIA");
  renderWithQuery(StatsPage, {});

  const week = await screen.findByRole("img", {
    name: (name) => name.startsWith(m.stats_weekday()),
  });
  expect(week.getAttribute("aria-label")).toMatch(/Mon: 10.*Sat: 60, Sun: 0$/);

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: m.common_year() }));
  await waitFor(() => expect(periods).toContain("YEAR"));

  // By time, then by count.
  expect(screen.getByText("400 h")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: m.common_count() }));
  expect(screen.getByText("52")).toBeTruthy();
  // Only what there is to see leads somewhere.
  expect(screen.getAllByRole("button", { name: m.common_see() })).toHaveLength(
    1,
  );
});

it("unfolds what one shares with the others", async () => {
  license.locked = false;
  appConfig.socialEnabled = true;
  server.use(
    http.get(apiUrl("/stats/social"), () =>
      HttpResponse.json({
        reviewsWritten: 34,
        avgReviewLength: 212,
        ratingVsCommunity: {
          sufficientData: true,
          sampleSize: 62,
          yourAverage: 7.9,
          communityAverage: 7.4,
        },
        commentsWritten: 48,
        rootCommentsCount: 19,
        replyCommentsCount: 29,
        spoilerCommentRatio: 0.12,
        reviewRevisionsCount: 6,
        helpfulVotesReceived: 41,
        mostVotedReviewVotes: 9,
        reactionsGiven: 86,
        reactionsReceived: 73,
        listsWritten: 7,
        listsPublicCount: 3,
        newFollowersByMonth: [month("2026-12", 5)],
        followerReciprocityRate: 0.72,
        socialActivityByMonth: [month("2026-12", 10)],
        contributionStreakDays: 5,
      }),
    ),
  );
  visit("/app/stats");
  renderWithQuery(StatsPage, {});

  expect(
    await screen.findByText(
      m.stats_vs_higher({ yours: "7.9", community: "7.4", count: "62" }),
    ),
  ).toBeTruthy();
  expect(screen.queryByText(m.stats_social_reactions_given())).toBeNull();
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: m.stats_social_detail() }));
  expect(
    await screen.findByText(m.stats_social_reactions_given()),
  ).toBeTruthy();
});

it("says when no listen has a date yet", async () => {
  license.locked = false;
  auth.user = { enabledDomains: ["MUSIC"] } as UserDto;
  server.use(
    http.get(apiUrl("/stats/music"), () =>
      HttpResponse.json({
        listenDurationMin: 2640,
        listensByMonth: [],
        totalTracks: 612,
        distinctArtistsCount: 38,
        topArtists: [{ label: "Radiohead", count: 9 }],
        releaseTypeSplit: [],
        mostRelistened: [],
        relistenShare: 0.31,
      }),
    ),
  );
  visit("/app/stats?domain=MUSIC");
  renderWithQuery(StatsPage, {});

  expect(await screen.findByText(m.stats_music_no_listens())).toBeTruthy();
  expect(screen.getByText("Radiohead")).toBeTruthy();
  expect(screen.getByText(m.stats_music_no_relistens())).toBeTruthy();
});
