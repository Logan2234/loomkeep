import type {
  GameDetailDto,
  GameEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GamePage from "./GamePage.svelte";

const DETAIL: GameDetailDto = {
  source: "IGDB",
  sourceId: "1942",
  title: "Outer Wilds",
  year: 2019,
  coverUrl: null,
  isAdult: false,
  overview: "Un système solaire dans une boucle.",
  backdropUrl: null,
  screenshots: [],
  genres: ["Aventure"],
  platforms: ["PC", "PlayStation 5"],
  releaseDate: "2019-05-28",
  releaseDatePrecision: "DAY",
  upcoming: false,
  website: null,
  stores: [
    { store: "GOG", url: "https://www.gog.com" },
    { store: "STEAM", url: "https://store.steampowered.com" },
  ],
  languages: [],
  similarGames: [],
  developers: [],
  publishers: [],
  developerRefs: [],
  publisherRefs: [],
  gameModes: ["Solo"],
  playerPerspectives: [],
  addons: [],
  otherVersions: [],
  franchises: [],
  ratings: [],
  storyline: null,
  trailerVideoId: null,
  ageRatingImageUrls: [],
  multiplayerModes: [],
  timeToBeat: null,
  commentTargetId: null,
  entry: null,
};

const ENTRY: GameEntryDto = {
  id: "entry",
  game: {
    id: "game",
    title: "Outer Wilds",
    coverUrl: null,
    canonicalSource: "IGDB",
    sourceId: "1942",
    releaseYear: 2019,
  },
  status: "PLAYING",
  rating: null,
  notes: null,
  favorite: false,
  playtimeMinutes: 480,
  usualPlaytimeMinutes: null,
  trackedPlaytimeMinutes: 480,
  steamPlaytimeMinutes: null,
  steamSyncedAt: null,
  lastSessionAt: null,
  startedAt: null,
  finishedAt: null,
  createdAt: "2026-10-01T00:00:00Z",
  playthroughs: [],
  ownershipStatus: "DIGITAL",
  ownershipSource: "Steam",
  lentOut: false,
  loanActive: false,
  loanPerson: null,
  loanSince: null,
  platform: "PC",
  releaseAlertsEnabled: false,
};

beforeEach(() => {
  server.use(
    http.get(apiUrl("/session-timer"), () => HttpResponse.json(null)),
    http.get(apiUrl("/games/entries/entry/sessions"), () =>
      HttpResponse.json({
        items: [],
        hasMore: false,
        totalSessions: 0,
        totalTrackedMinutes: 0,
        weekMinutes: 0,
        weekSessions: 0,
        weekDays: [],
        activePlaythrough: null,
        estimatedCompletionDate: null,
      }),
    ),
    http.get(apiUrl("/reviews/*"), () => HttpResponse.json(null)),
  );
});

function renderPage(
  detail: Partial<GameDetailDto> = {},
  entry: GameEntryDto | null = ENTRY,
) {
  const actions = {
    onAdd: vi.fn(),
    onPatch: vi.fn(),
    onRemove: vi.fn(),
    onToggleAlerts: vi.fn(),
    onShare: vi.fn(),
    onEnlargeCover: vi.fn(),
  };
  renderWithQuery(GamePage, {
    detail: { ...DETAIL, ...detail },
    detailKey: ["detail"],
    entry,
    saga: null,
    sagaKey: ["saga"],
    shownIds: new Set<string>(),
    saving: false,
    ...actions,
  });
  return { ...actions, user: userEvent.setup() };
}

const buttons = (name: string) => screen.queryAllByRole("button", { name });

describe("GamePage", () => {
  it("offers only to add a game not tracked", async () => {
    const { user, onAdd } = renderPage({}, null);

    await user.click(buttons(m.library_add())[0]);
    expect(onAdd).toHaveBeenCalledOnce();
    expect(buttons(m.game_session_add_short())).toHaveLength(0);
    expect(screen.queryByText(m.reviews_your_rating())).toBeNull();
  });

  it("opens the session window from the header", async () => {
    const { user } = renderPage();

    await user.click(buttons(m.game_session_add_short())[0]);
    expect(
      await screen.findByRole("dialog", { name: m.game_session_add_short() }),
    ).toBeTruthy();
  });

  it("corrects the status from its pill", async () => {
    const { user, onPatch } = renderPage();

    await user.click(
      screen.getByRole("button", {
        name: m.work_status_change({ status: m.game_status_playing() }),
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: m.library_status_completed(),
      }),
    );
    expect(onPatch).toHaveBeenCalledExactlyOnceWith({ status: "COMPLETED" });
  });

  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString();

  it("proposes to pause a game left alone, and only that one", async () => {
    const { user, onPatch } = renderPage(
      {},
      { ...ENTRY, lastSessionAt: daysAgo(36) },
    );

    expect(
      screen.getByText(m.library_idle_play_weeks({ count: 5 })),
    ).toBeTruthy();
    await user.click(buttons(m.library_pause())[0]);
    expect(onPatch).toHaveBeenCalledExactlyOnceWith({ status: "PAUSED" });
  });

  it("takes a paused game up again from its main action", async () => {
    const { user, onPatch } = renderPage(
      {},
      { ...ENTRY, status: "PAUSED", lastSessionAt: daysAgo(36) },
    );

    expect(buttons(m.library_pause())).toHaveLength(0);
    await user.click(buttons(m.media_resume())[0]);
    expect(onPatch).toHaveBeenCalledExactlyOnceWith({ status: "PLAYING" });
  });

  it("doesn't offer to pause a game without an end", async () => {
    const { user } = renderPage({}, { ...ENTRY, status: "ONGOING" });

    await user.click(
      screen.getByRole("button", {
        name: m.work_status_change({ status: m.game_status_ongoing() }),
      }),
    );
    await screen.findByRole("menuitem", { name: m.library_status_completed() });
    expect(
      screen.queryByRole("menuitem", { name: m.media_status_paused() }),
    ).toBeNull();
  });

  it("puts the store it was bought in first", () => {
    renderPage();

    const stores = screen
      .getAllByRole("link")
      .filter((link) => /gog|steam/.test(link.getAttribute("href") ?? ""));
    expect(stores.map((link) => link.textContent?.trim())).toEqual([
      expect.stringMatching(/^Steam/),
      "GOG",
    ]);
    expect(screen.getByText(m.work_bought_here())).toBeTruthy();
  });

  it("offers a reminder, and nothing to track, before the release", async () => {
    const { user, onToggleAlerts } = renderPage({
      upcoming: true,
      releaseDate: "2099-01-01",
      releaseDatePrecision: "YEAR",
    });

    // Under the title, and again in the bar of a scrolled page.
    expect(
      screen.getAllByText(m.game_release_year({ year: 2099 })),
    ).toHaveLength(2);
    expect(buttons(m.session_timer_short())).toHaveLength(0);
    await user.click(buttons(m.work_notify_me())[0]);
    expect(onToggleAlerts).toHaveBeenCalledOnce();
  });
});
