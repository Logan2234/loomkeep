import type { LibraryEntryDto, UserDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { formatRuntime } from "#lib/ui/format.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ToWatchWidget from "./ToWatchWidget.svelte";

beforeEach(() => {
  auth.user = { id: "u1", username: "alice" } as UserDto;
});

afterEach(() => {
  auth.user = null;
  applyUiVersion(false);
});

it("leaves out the films still to come", async () => {
  const upcoming = {
    id: "1",
    status: "PLANNED",
    updatedAt: "2026-10-01T00:00:00.000Z",
    lastWatchedAt: null,
    progress: null,
    mediaItem: {
      id: "m1",
      type: "MOVIE",
      title: "Avengers: Doomsday",
      coverUrl: null,
      canonicalSource: "TMDB",
      sourceId: "1",
      upcoming: true,
    },
  } as unknown as LibraryEntryDto;
  server.use(
    http.get(apiUrl("/media"), ({ request }) =>
      HttpResponse.json({
        items:
          new URL(request.url).searchParams.get("status") === "PLANNED"
            ? [upcoming]
            : [],
        hasMore: false,
      }),
    ),
  );

  renderWithQuery(ToWatchWidget, {
    widget: { id: "w1", type: "toWatch", x: 0, y: 0, w: 4, h: 2 },
    size: { width: 640, height: 320 },
  });

  expect(await screen.findByText(m.home_nothing_to_watch())).toBeTruthy();
  expect(screen.queryAllByText("Avengers: Doomsday")).toHaveLength(0);
});

const show = (id: string, title: string, watched: number) =>
  ({
    id,
    status: "WATCHING",
    updatedAt: `2026-10-0${9 - Number(id)}T00:00:00.000Z`,
    lastWatchedAt: null,
    progress: {
      watchedEpisodes: watched,
      totalEpisodes: 20,
      nextEpisode: {
        episodeId: `next-${id}`,
        seasonNumber: 2,
        episodeNumber: watched + 1,
        title: `Part ${watched + 1}`,
        runtimeMin: 50,
      },
    },
    mediaItem: {
      id: `m${id}`,
      type: "SERIES",
      title,
      coverUrl: null,
      canonicalSource: "TMDB",
      sourceId: id,
    },
  }) as unknown as LibraryEntryDto;

function featuredShows() {
  server.use(
    http.get(apiUrl("/media"), ({ request }) =>
      HttpResponse.json({
        items:
          new URL(request.url).searchParams.get("status") === "WATCHING"
            ? [show("1", "Silo", 6), show("2", "Andor", 1)]
            : [],
        hasMore: false,
      }),
    ),
  );
}

function featured() {
  featuredShows();
  renderWithQuery(ToWatchWidget, {
    widget: {
      id: "w1",
      type: "toWatch",
      x: 0,
      y: 0,
      w: 8,
      h: 8,
      config: { display: "featured" },
    },
    size: { width: 700, height: 432 },
  });
}

it("features one work in the V2 and swaps it for a thumbnail", async () => {
  applyUiVersion(true);
  featured();

  expect(await screen.findByRole("heading", { name: "Silo" })).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: m.home_featured_episode_seen({ season: 2, episode: 7 }),
    }),
  ).toBeTruthy();

  await fireEvent.click(screen.getByRole("button", { name: "Andor" }));

  expect(screen.getByRole("heading", { name: "Andor" })).toBeTruthy();
  expect(
    screen.getByText(m.home_episode_long({ season: 2, episode: 2 }), {
      exact: false,
      selector: "p",
    }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      m.home_left_time({
        left: m.home_left_many({ count: 19 }),
        time: formatRuntime(950),
      }),
    ),
  ).toBeTruthy();
});

it("keeps the row of posters in the V1, whatever was chosen in the V2", async () => {
  featured();

  expect(await screen.findByText("▶ S02E07")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Silo" })).toBeNull();
});

// The level and the streak shown beside it, whose animations wait for it.
it("refreshes the XP and the streak once an episode is marked", async () => {
  featuredShows();
  server.use(
    http.post(apiUrl("/media/episodes/:id/watches"), () =>
      HttpResponse.json({}),
    ),
  );
  const { client } = renderWithQuery(ToWatchWidget, {
    widget: { id: "w1", type: "toWatch", x: 0, y: 0, w: 8, h: 6 },
    size: { width: 700, height: 320 },
  });
  const refreshed = vi.spyOn(client, "invalidateQueries");

  await fireEvent.click(await screen.findByText("▶ S02E07"));

  await waitFor(() => {
    const touched = refreshed.mock.calls.map(([filter]) => filter?.queryKey);
    expect(touched).toContainEqual(keys.gamification.progression());
    expect(touched).toContainEqual(keys.profile.detail("alice"));
  });
});
