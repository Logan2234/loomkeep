import type {
  PodcastDetailDto,
  PodcastEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor } from "@testing-library/svelte";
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

function renderPage(detail: PodcastDetailDto, episodesSetAside = 0) {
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
      return HttpResponse.json({ ...ENTRY, episodesSetAside });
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
      screen.getAllByRole("button", { name: m.common_follow() })[0],
    );
    expect(patches).toEqual([{ status: "LISTENING" }]);
  });

  it.each([
    ["follows it at once", m.common_follow, "LISTENING"],
    ["keeps it for later", m.podcast_add_for_later, "TO_LISTEN"],
  ])("offers a podcast not in the library: %s", async (_, label, status) => {
    renderPage({ ...DETAIL, commentTargetId: null, entry: null });
    const added: unknown[] = [];
    server.use(
      http.put(apiUrl("/podcasts"), async ({ request }) => {
        added.push(await request.json());
        return HttpResponse.json(ENTRY);
      }),
    );

    await userEvent.click(
      (await screen.findAllByRole("button", { name: label() })).at(-1)!,
    );
    await waitFor(() =>
      expect(added).toEqual([
        { source: "PODCAST_INDEX", sourceId: "guid-1", status },
      ]),
    );
  });
});

it("offers a note, not an ownership no podcast has", async () => {
  renderPage(DETAIL);

  expect(
    await screen.findByRole("button", { name: m.tracking_write_note() }),
  ).toBeTruthy();
  expect(screen.queryByText(m.tracking_add_ownership())).toBeNull();
});

it("offers to count what a show brought out while it was left aside", async () => {
  const patches = renderPage(
    { ...DETAIL, entry: { ...ENTRY, status: "DROPPED" } },
    12,
  );

  await userEvent.click(
    (await screen.findAllByRole("button", { name: m.common_follow() }))[0],
  );
  const message = m.podcast_set_aside_many({ count: 12 });
  await waitFor(() =>
    expect(toast.items.map((item) => item.message)).toContain(message),
  );
  toast.selectAction(toast.items.find((item) => item.message === message)!.id);
  await waitFor(() =>
    expect(patches).toEqual([{ status: "LISTENING" }, { countMissed: true }]),
  );
});
