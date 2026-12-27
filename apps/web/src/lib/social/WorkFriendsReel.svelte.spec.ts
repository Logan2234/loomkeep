import type { WorkFriendsDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import WorkFriendsReel from "./WorkFriendsReel.svelte";

const NOWHERE = {
  season: null,
  episode: null,
  page: null,
  pageCount: null,
  playtimeMinutes: null,
  updatedAt: "2026-12-20T10:00:00.000Z",
};

const friend = (
  name: string,
  progress: Partial<WorkFriendsDto["friends"][number]>,
): WorkFriendsDto["friends"][number] => ({
  ...NOWHERE,
  status: "WATCHING",
  rating: null,
  user: {
    id: name,
    username: name,
    displayName: name,
    avatarUrl: null,
  } as WorkFriendsDto["friends"][number]["user"],
  ...progress,
});

const names = () =>
  screen.getAllByRole("listitem").map((li) => li.textContent?.trim());

describe("WorkFriendsReel", () => {
  it("lists everyone from the furthest, the viewer among them", () => {
    render(WorkFriendsReel, {
      domain: "MEDIA",
      data: {
        seasons: [8, 10],
        me: { ...NOWHERE, status: "WATCHING", season: 2, episode: 1 },
        friends: [
          friend("Emma", { season: 1, episode: 5 }),
          friend("Alice", { season: 2, episode: 6 }),
          friend("David", { status: "COMPLETED", rating: 9 }),
        ],
      },
    });

    const [david, alice, me, emma] = names();
    expect(david).toContain("David");
    expect(alice).toContain(m.media_episode_place({ season: 2, episode: 6 }));
    expect(me).toContain(m.common_you());
    expect(emma).toContain("Emma");
    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(
      screen.getByText(m.work_friends_season_tab({ season: 2 })),
    ).toBeTruthy();
  });

  it("keeps to the list for a work without a length", () => {
    render(WorkFriendsReel, {
      domain: "GAMES",
      data: {
        seasons: [],
        me: null,
        friends: [
          friend("Julie", { status: "DROPPED" }),
          friend("Alice", { status: "PLAYING", playtimeMinutes: 600 }),
          friend("Emma", { status: "BACKLOG" }),
        ],
      },
    });

    expect(names().map((n) => n?.split(" ")[0])).toEqual([
      "Alice",
      "Emma",
      "Julie",
    ]);
  });
});
