import type { ReviewDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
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
    http.get(apiUrl("/reviews/GAME/g1"), () => HttpResponse.json([])),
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
});
