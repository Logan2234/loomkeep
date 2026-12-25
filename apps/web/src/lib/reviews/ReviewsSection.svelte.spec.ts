import type { ReviewDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReviewsSection from "./ReviewsSection.svelte";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const mine = {
  id: "r1",
  targetType: "GAME",
  targetId: "g1",
  rating: 8,
  text: "Great",
  visibility: "PUBLIC",
  spoilerTag: false,
  createdAt: "2026-11-24T10:00:00.000Z",
  updatedAt: "2026-11-24T10:00:00.000Z",
  author: null,
  voteScore: 0,
  myVote: null,
  byFriend: false,
} as ReviewDto;

function stubReview(review: ReviewDto | null) {
  server.use(
    http.get(apiUrl("/reviews/me/GAME/g1"), () => HttpResponse.json(review)),
    http.get(apiUrl("/reviews/GAME/g1"), () =>
      HttpResponse.json({ items: [], hasMore: false }),
    ),
    http.get(apiUrl("/reviews/GAME/g1/summary"), () =>
      HttpResponse.json({
        count: 0,
        othersCount: 0,
        average: null,
        friendsAverage: null,
        distribution: Array(11).fill(0),
      }),
    ),
  );
}

function renderSection() {
  renderWithQuery(ReviewsSection, {
    targetType: "GAME",
    targetId: "g1",
    workTitle: "Game",
  });
}

beforeEach(() => {
  appConfig.socialEnabled = false;
});

afterEach(() => {
  appConfig.socialEnabled = false;
});

describe("ReviewsSection", () => {
  it("offers to add a review from the header while there is none", async () => {
    stubReview(null);
    renderSection();

    expect(
      await screen.findByRole("button", { name: m.common_add() }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.common_edit() })).toBe(null);
  });

  it("edits my review from its card only, not from the header too", async () => {
    stubReview(mine);
    renderSection();

    expect(
      await screen.findByRole("button", { name: m.common_edit() }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: m.common_edit() }),
    ).toHaveLength(1);
    expect(screen.queryByRole("button", { name: m.common_add() })).toBe(null);
  });

  it("loads others' reviews a page at a time, in the order asked of the server", async () => {
    appConfig.socialEnabled = true;
    const other = (id: string, text: string) =>
      ({ ...mine, id, text, author: null }) as ReviewDto;
    const asked: string[] = [];
    server.use(
      http.get(apiUrl("/reviews/me/GAME/g1"), () => HttpResponse.json(null)),
      http.get(apiUrl("/reviews/GAME/g1/summary"), () =>
        HttpResponse.json({
          count: 2,
          othersCount: 2,
          average: 8,
          friendsAverage: null,
          distribution: [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0],
        }),
      ),
      http.get(apiUrl("/reviews/GAME/g1"), ({ request }) => {
        const url = new URL(request.url);
        const page = url.searchParams.get("page");
        asked.push(`${url.searchParams.get("sort")}:${page}`);
        return HttpResponse.json(
          page === "1"
            ? { items: [other("a", "First page")], hasMore: true }
            : { items: [other("b", "Second page")], hasMore: false },
        );
      }),
    );
    renderSection();

    expect(await screen.findByText("First page")).toBeTruthy();
    expect(
      screen.getByText(m.reviews_section_community_title({ count: 2 })),
    ).toBeTruthy();
    expect(screen.queryByText("Second page")).toBe(null);

    await fireEvent.click(
      screen.getByRole("button", { name: m.common_load_more() }),
    );

    expect(await screen.findByText("Second page")).toBeTruthy();
    expect(asked).toEqual(["useful:1", "useful:2"]);
    expect(screen.queryByRole("button", { name: m.common_load_more() })).toBe(
      null,
    );
  });
});

describe("ReviewsSection, V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("names each author beside their rating, and votes on others' only", async () => {
    appConfig.socialEnabled = true;
    stubReview(mine);
    const other = {
      ...mine,
      id: "r2",
      rating: 8.5,
      text: "Dense",
      voteScore: 1,
      author: {
        username: "alice",
        displayName: "Alice",
        avatarUrl: null,
        xp: 0,
      },
    };
    let voted = false;
    server.use(
      http.get(apiUrl("/reviews/GAME/g1"), () =>
        HttpResponse.json({ items: [other], hasMore: false }),
      ),
      http.get(apiUrl("/reviews/GAME/g1/summary"), () =>
        HttpResponse.json({
          count: 2,
          othersCount: 1,
          average: 8.3,
          friendsAverage: null,
          distribution: Array(11).fill(0),
        }),
      ),
      http.put(apiUrl("/reviews/r2/vote"), () => {
        voted = true;
        return HttpResponse.json({ score: 2, myVote: "UP" });
      }),
    );
    renderSection();

    expect(await screen.findByText(m.reviews_mine_title())).toBeTruthy();
    expect(await screen.findByText("Alice")).toBeTruthy();
    expect(screen.getByText("8.5")).toBeTruthy();

    await fireEvent.click(
      screen.getByRole("button", { name: m.reviews_section_vote_up() }),
    );
    expect(
      await screen.findByText(m.reviews_useful_score({ score: 2 })),
    ).toBeTruthy();
    expect(voted).toBe(true);
  });
});
