import type {
  PodcastDetailDto,
  PodcastEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => ({
  page: {
    params: { id: "guid-1" },
    url: new URL("http://localhost/app/podcasts/guid-1"),
  },
}));

const ENTRY: PodcastEntryDto = {
  id: "entry",
  podcast: {
    id: "item",
    title: "Radiolab",
    author: "WNYC Studios",
    coverUrl: null,
    canonicalSource: "PODCAST_INDEX",
    sourceId: "guid-1",
  },
  status: "TO_LISTEN",
  rating: null,
  notes: null,
  favorite: false,
  startedAt: null,
  finishedAt: null,
  createdAt: "2026-12-24T00:00:00Z",
  episodesToListen: 0,
  waitingMin: null,
  episodeAlertsEnabled: false,
};

const DETAIL: PodcastDetailDto = {
  source: "PODCAST_INDEX",
  sourceId: "guid-1",
  title: "Radiolab",
  author: "WNYC Studios",
  coverUrl: null,
  overview: "Curiosity on bended knee.",
  genres: ["Science"],
  language: "en",
  siteUrl: "https://radiolab.org/",
  latestEpisodeAt: "2026-12-18T15:00:00Z",
  commentTargetId: "item",
  entry: ENTRY,
};

function renderPage(detail: PodcastDetailDto) {
  const patches: unknown[] = [];
  server.use(
    http.get(apiUrl("/podcasts/podcast_index/guid-1"), () =>
      HttpResponse.json(detail),
    ),
    http.get(apiUrl("/podcasts/podcast_index/guid-1/episodes"), () =>
      HttpResponse.json({
        items: [],
        hasMore: false,
        total: 0,
        hasOlderEpisodes: false,
      }),
    ),
    http.get(apiUrl("/podcasts/podcast_index/guid-1/progress"), () =>
      HttpResponse.json({
        wave: [],
        hasEarlier: false,
        total: 0,
        next: null,
        episodesToListen: 0,
        waitingMin: null,
        waitingEstimated: false,
        heard: 0,
        listenedMin: 0,
        favorites: 0,
      }),
    ),
    http.get(apiUrl("/reviews/*"), () => HttpResponse.json(null)),
    http.patch(apiUrl("/podcasts/entries/entry"), async ({ request }) => {
      patches.push(await request.json());
      return HttpResponse.json(ENTRY);
    }),
  );
  renderWithQuery(Page, {});
  return patches;
}

describe("podcast page", () => {
  it("shows the podcast and starts following it", async () => {
    const patches = renderPage(DETAIL);

    expect(
      (await screen.findAllByText("Curiosity on bended knee.")).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", { name: "radiolab.org ↗" })[0],
    ).toHaveProperty("href", "https://radiolab.org/");

    await userEvent.click(
      screen.getAllByRole("button", { name: m.podcast_start_listening() })[0],
    );
    expect(patches).toEqual([{ status: "LISTENING" }]);
  });

  it("offers to add a podcast not in the library", async () => {
    renderPage({ ...DETAIL, commentTargetId: null, entry: null });

    await screen.findAllByText("Curiosity on bended knee.");
    expect(
      screen.queryByRole("button", { name: m.podcast_start_listening() }),
    ).toBeNull();
    expect(
      screen.getAllByRole("button", { name: m.library_add() }).length,
    ).toBeGreaterThan(0);
  });
});

it("offers a note, not an ownership no podcast has", async () => {
  renderPage(DETAIL);

  expect(
    await screen.findByRole("button", { name: m.tracking_write_note() }),
  ).toBeTruthy();
  expect(screen.queryByText(m.tracking_add_ownership())).toBeNull();
});
