import type { PodcastEntryDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it } from "vitest";
import PodcastsToListenWidget from "./PodcastsToListenWidget.svelte";

const show = (title: string, episodesToListen: number) =>
  ({
    id: title,
    podcast: { title, sourceId: `guid-${title}`, coverUrl: null },
    episodesToListen,
  }) as PodcastEntryDto;

const mount = (shows: PodcastEntryDto[], sort?: "title") => {
  server.use(
    http.get(apiUrl("/podcasts/to-listen"), () => HttpResponse.json(shows)),
  );
  renderWithQuery(PodcastsToListenWidget, {
    widget: {
      id: "w",
      type: "podcastsToListen",
      x: 0,
      y: 0,
      w: 9,
      h: 6,
      config: sort && { sort },
    },
    size: { width: 900, height: 320 },
  });
};

beforeEach(() => {
  auth.user = {} as UserDto;
});
afterEach(() => {
  auth.user = null;
});

const hrefs = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .filter((href) => href?.startsWith("/app/podcasts/"));

it("lists the shows waiting in the server's order, with how many episodes", async () => {
  mount([show("Radiolab", 3), show("Daily", 1)]);

  expect(
    await screen.findByText(m.podcast_to_listen_many({ count: 3 })),
  ).toBeTruthy();
  expect(screen.getByText(m.podcast_to_listen_one({ count: 1 }))).toBeTruthy();
  expect([...new Set(hrefs())]).toEqual([
    "/app/podcasts/guid-Radiolab",
    "/app/podcasts/guid-Daily",
  ]);
});

it("sorts them by title when asked to", async () => {
  mount([show("Radiolab", 3), show("Daily", 1)], "title");

  await screen.findByText(m.podcast_to_listen_many({ count: 3 }));
  expect([...new Set(hrefs())]).toEqual([
    "/app/podcasts/guid-Daily",
    "/app/podcasts/guid-Radiolab",
  ]);
});

it("says so when nothing waits", async () => {
  mount([]);

  expect(await screen.findByText(m.home_podcasts_up_to_date())).toBeTruthy();
});
