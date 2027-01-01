import type {
  LibraryEntryDto,
  MediaDetailDto,
} from "#lib/api/generated/contracts.js";
import { MEDIA_STATUS_META } from "#lib/constants/status-labels.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MediaPage from "./MediaPage.svelte";

const FILM = {
  source: "TMDB",
  sourceId: "693134",
  type: "MOVIE",
  title: "Dune : Deuxième partie",
  year: 2024,
  coverUrl: null,
  backdropUrl: null,
  isAdult: false,
  overview: null,
  genres: [],
  movieRelease: null,
  airingFinished: true,
  runtimeMin: 166,
  seasons: [],
  commentTargetId: null,
} as unknown as MediaDetailDto;

const entry = (over: Partial<LibraryEntryDto>) =>
  ({
    id: "entry",
    mediaItem: { id: "item" },
    status: "PLANNED",
    favorite: false,
    notes: null,
    replays: [],
    timesSeen: 0,
    rewatching: false,
    rewatchStartedAt: null,
    ownershipStatus: "NONE",
    ownershipSource: null,
    lentOut: false,
    loanPerson: null,
    updatedAt: new Date().toISOString(),
    lastWatchedAt: null,
    finishedAt: null,
    ...over,
  }) as unknown as LibraryEntryDto;

beforeEach(() => {
  appConfig.socialEnabled = false;
  server.use(
    http.get(apiUrl("/reviews/me/MEDIA/item"), () => HttpResponse.json(null)),
    http.get(apiUrl("/media/movie/693134/saga"), () =>
      HttpResponse.json({ saga: null }),
    ),
  );
});

function renderPage(
  over: Partial<LibraryEntryDto> | null,
  upcoming = false,
  detail = FILM,
) {
  const handlers = {
    onAdd: vi.fn(),
    onPatch: vi.fn(),
    onRemove: vi.fn(),
    onAddReplay: vi.fn(),
    onAddPastReplay: vi.fn(),
    onRemoveReplay: vi.fn(),
    onToggleMovieAlerts: vi.fn(),
    onToggleEpisodeAlerts: vi.fn(),
    onShare: vi.fn(),
    onEnlargeCover: vi.fn(),
    reload: vi.fn(async () => {}),
  };
  renderWithQuery(MediaPage, {
    detail,
    extras: undefined,
    entry: over && entry(over),
    upcoming,
    estimatedEnd: null,
    saving: false,
    seasons: [],
    ...handlers,
  });
  return { ...handlers, user: userEvent.setup() };
}

// The header's row and the bar that takes over from it hold the same actions.
const button = (name: string) => screen.getAllByRole("button", { name })[0];

describe("a film's page", () => {
  it("only offers to add a film that isn't tracked", async () => {
    const { onAdd, user } = renderPage(null);

    expect(screen.queryByText(m.reviews_your_rating())).toBeNull();
    expect(screen.queryByText(m.tracking_title())).toBeNull();
    await user.click(button(m.library_add()));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("marks it watched", async () => {
    const first = renderPage({});
    await first.user.click(button(m.media_episode_watched()));
    expect(first.onPatch).toHaveBeenCalledWith({ status: "COMPLETED" });
  });

  it("counts a new viewing of a film already seen", async () => {
    const { onAddReplay, user } = renderPage({
      status: "COMPLETED",
      finishedAt: "2026-04-02T12:00:00",
    });
    await user.click(button(m.work_seen_again()));
    expect(onAddReplay).toHaveBeenCalledOnce();
  });

  it("lists the viewings, each rewatch removable, and adds a past one", async () => {
    const { onAddPastReplay, onRemoveReplay, user } = renderPage({
      status: "COMPLETED",
      firstFinishedAt: "2018-08-18T12:00:00",
      replays: [{ id: "again", finishedAt: "2022-02-05T12:00:00" }],
      timesSeen: 2,
    });
    expect(screen.getByText(m.media_viewing_first())).toBeTruthy();
    await user.click(button(m.media_delete_rewatch()));
    expect(onRemoveReplay).toHaveBeenCalledWith("again");

    await user.click(button(m.media_rewatch_add_past()));
    // Beside the reviews' own "Add": this one waits for its date.
    const add = screen
      .getAllByRole<HTMLButtonElement>("button", { name: m.common_add() })
      .find((candidate) => candidate.disabled)!;
    await fireEvent.input(
      screen.getAllByLabelText(m.media_rewatch_past_date())[0],
      { target: { value: "2015-06-01" } },
    );
    await user.click(add);
    expect(onAddPastReplay).toHaveBeenCalledWith(
      new Date("2015-06-01T12:00:00").toISOString(),
    );
  });

  it("adds a past rewatch nobody can date", async () => {
    const { onAddPastReplay, user } = renderPage({
      status: "COMPLETED",
      timesSeen: 1,
    });
    await user.click(button(m.media_rewatch_add_past()));
    await user.click(button(m.media_rewatch_past_unknown()));
    expect(onAddPastReplay).toHaveBeenCalledWith(null);
  });

  it("changes the status from its pill", async () => {
    const { onPatch, user } = renderPage({ status: "COMPLETED" });
    await user.click(
      screen.getByRole("button", {
        name: new RegExp(m.media_episode_watched()),
        expanded: false,
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: m.media_mark_unwatched() }),
    );
    expect(onPatch).toHaveBeenCalledWith({ status: "PLANNED" });
  });

  it("offers to be told about a film still to come out", async () => {
    const { onToggleMovieAlerts, user } = renderPage({}, true);
    expect(screen.queryByText(m.reviews_your_rating())).toBeNull();
    await user.click(button(m.work_notify_me()));
    expect(onToggleMovieAlerts).toHaveBeenCalledOnce();
  });
});

describe("a series' status", () => {
  const SERIES = { ...FILM, type: "SERIES", airingFinished: false } as const;

  const menuOf = async (status: LibraryEntryDto["status"]) => {
    const page = renderPage(
      { status, rewatching: status === "REWATCHING", timesSeen: 1 },
      false,
      SERIES,
    );
    const pill = screen
      .getAllByText(MEDIA_STATUS_META[status].label)
      .map((face) => face.closest("button"))
      .find((candidate) => candidate !== null);
    if (pill) await page.user.click(pill);
    return {
      ...page,
      actions: screen
        .queryAllByRole("menuitem")
        .map((item) => item.textContent.trim()),
    };
  };

  it("has nothing to change once completed: rewatching is the main action", async () => {
    const { actions, onPatch, user } = await menuOf("COMPLETED");
    expect(actions).toEqual([]);
    await user.click(button(m.media_rewatch()));
    expect(onPatch).toHaveBeenCalledWith({ rewatching: true });
  });

  it("offers to rewatch or drop a series caught up on", async () => {
    const { actions } = await menuOf("UP_TO_DATE");
    expect(actions).toEqual([m.media_rewatch(), m.media_drop_tracking()]);
  });

  it("finishes a rewatch, episodes skipped or not", async () => {
    const finishing = await menuOf("REWATCHING");
    expect(finishing.actions).toEqual([
      m.media_rewatch_finish(),
      m.media_rewatch_stop(),
    ]);
    await finishing.user.click(
      screen.getByRole("menuitem", { name: m.media_rewatch_finish() }),
    );
    expect(finishing.onPatch).toHaveBeenCalledWith({
      rewatching: false,
      rewatchDone: true,
    });
  });

  it("asks before stopping a rewatch, which doesn't count", async () => {
    const { onPatch, user } = await menuOf("REWATCHING");
    await user.click(
      screen.getByRole("menuitem", { name: m.media_rewatch_stop() }),
    );
    expect(onPatch).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: m.media_rewatch_stop() }),
    );
    expect(onPatch).toHaveBeenCalledWith({ rewatching: false });
  });
});
