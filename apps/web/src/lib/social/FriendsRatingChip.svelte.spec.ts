import type { WorkFriendDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import FriendsRatingChip from "./FriendsRatingChip.svelte";

const friend = (username: string, rating: number | null): WorkFriendDto => ({
  status: "READ",
  season: null,
  episode: null,
  page: null,
  pageCount: null,
  playtimeMinutes: null,
  updatedAt: "2026-10-01T00:00:00.000Z",
  user: {
    id: username,
    username,
    displayName: username,
    profileAccess: "PUBLIC",
    avatarUrl: null,
  },
  rating,
});

function answer(friends: WorkFriendDto[]) {
  server.use(
    http.get(apiUrl("/social/works/:type/:id/friends"), () =>
      HttpResponse.json({ friends, me: null, seasons: [] }),
    ),
  );
}

describe("FriendsRatingChip", () => {
  it("shows the friends' average and how many ratings it rests on", async () => {
    answer([friend("lea", 9), friend("max", 7.5), friend("zoe", null)]);
    renderWithQuery(FriendsRatingChip, {
      targetType: "BOOK",
      targetId: "book-1",
    });

    const chip = await screen.findByRole("img", {
      name: m.work_friends_rating_label_many({ rating: "8.3", count: 2 }),
    });
    expect(chip.textContent).toContain(m.work_friends_count_many({ count: 2 }));
  });

  it("stays out of the way when no friend left a readable rating", async () => {
    answer([friend("lea", null)]);
    renderWithQuery(FriendsRatingChip, {
      targetType: "BOOK",
      targetId: "book-1",
    });

    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("img")).toBeNull();
  });
});
