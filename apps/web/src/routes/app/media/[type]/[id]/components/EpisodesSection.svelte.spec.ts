import { ApiError } from "#lib/api/core.js";
import { resolveApiError } from "#lib/api/errors.js";
import type {
  LibraryEntryDto,
  MediaDetailEpisodeDto,
  MediaDetailSeasonDto,
} from "#lib/api/generated/contracts.js";
import { chat } from "#lib/chat/chat.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { type MediaType } from "@loomkeep/shared/enums";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { scoreLabel, upcomingLabel } from "./episode-format";
import EpisodesSection from "./EpisodesSection.svelte";

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

function episode(
  season: number,
  number: number,
  watchCount = 0,
): MediaDetailEpisodeDto {
  return {
    id: `s${season}e${number}`,
    number,
    title: `Episode ${season}.${number}`,
    airDate: inDays(-30),
    runtimeMin: null,
    overview: null,
    stillUrl: null,
    voteAverage: null,
    voteCount: null,
    reviewCount: null,
    reviewAverage: null,
    myRating: null,
    commentCount: 0,
    watchCount,
    seen: watchCount > 0,
    watches: Array.from({ length: watchCount }, (_, i) => ({
      id: `w${season}${number}${i}`,
      episodeId: `s${season}e${number}`,
      watchedAt: inDays(-1 - i),
    })),
  };
}

function season(
  number: number,
  watched: number[] = [],
  count = 3,
): MediaDetailSeasonDto {
  return {
    id: `season${number}`,
    number,
    title: null,
    overview: null,
    coverUrl: null,
    airDate: null,
    voteAverage: null,
    reviewCount: null,
    reviewAverage: null,
    myRating: null,
    episodes: Array.from({ length: count }, (_, i) =>
      episode(number, i + 1, watched.includes(i + 1) ? 1 : 0),
    ),
  };
}

const ENTRY = { id: "entry" } as LibraryEntryDto;

let requests: string[];
let batches: { action: string; episodeIds: string[] }[];
let undos: unknown[];

afterEach(() => {
  toast.items.map((t) => t.id).forEach((id) => toast.dismiss(id));
});

beforeEach(() => {
  requests = [];
  batches = [];
  undos = [];

  const record = ({ request }: { request: Request }) => {
    requests.push(
      `${request.method} ${new URL(request.url).pathname.replace(/^\/api/, "")}`,
    );
    return new HttpResponse(null, { status: 201 });
  };

  const recordRemoval = (info: {
    request: Request;
    params: { id?: string };
  }) => {
    record(info);
    return HttpResponse.json({
      removed: [
        {
          episodeId: info.params.id ?? "s1e1",
          watchedAt: "2024-03-03T00:00:00.000Z",
        },
      ],
    });
  };

  server.use(
    http.post(apiUrl("/media/episodes/:id/watches"), record),
    http.delete(apiUrl("/media/episodes/:id/watches"), recordRemoval),
    http.post(apiUrl("/media/episodes/:id/watch-through"), record),
    http.post(apiUrl("/media/seasons/:id/watches"), record),
    http.post(apiUrl("/media/episodes/watches/batch"), async ({ request }) => {
      const body = (await request.json()) as {
        action: string;
        episodeIds: string[];
      };
      batches.push(body);
      return HttpResponse.json({
        created:
          body.action === "unwatch"
            ? []
            : body.episodeIds.map((episodeId, i) => ({
                id: `new${i}`,
                episodeId,
              })),
        removed:
          body.action === "unwatch"
            ? body.episodeIds.map((episodeId) => ({
                episodeId,
                watchedAt: "2024-03-03T00:00:00.000Z",
              }))
            : [],
      });
    }),
    http.post(apiUrl("/media/episodes/watches/undo"), async ({ request }) => {
      undos.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(apiUrl("/media/seasons/:id/watches"), recordRemoval),
    http.get(
      apiUrl("/media/tmdb/:id/seasons/:season/episodes/:episode/media"),
      () => HttpResponse.json({ images: [], videos: [] }),
    ),
  );
});

function renderSection(
  seasons: MediaDetailSeasonDto[],
  entry: LibraryEntryDto | null = ENTRY,
  mediaType: MediaType = "SERIES",
) {
  const props = $state({
    seasons,
    entry,
    mediaType,
    sourceId: "1396",
    reload: vi.fn(async () => {}),
  });
  renderWithQuery(EpisodesSection, props);
  return { props, user: userEvent.setup() };
}

const seasonTab = (number: number) =>
  screen.getByRole("tab", {
    name: new RegExp(`^${m.common_season()} ${number},`),
  });

async function openSeason(user: ReturnType<typeof userEvent.setup>, n = 1) {
  await user.click(seasonTab(n));
}

const markButtons = () =>
  screen
    .getAllByRole("button", {
      name: new RegExp(
        `^${m.media_mark_watched_code({ code: "S" })}|S\\d+ E\\d+`,
      ),
    })
    .filter((b) => b.title === m.media_mark_watched_short());

const watchedTick = (code: string) =>
  screen.queryByRole("button", {
    name: `${m.media_episode_watched()} ${code}`,
  });

const openRow = (season: number, episode: number) =>
  screen.getByRole("button", {
    name: m.media_episode_open({
      code: `S${season} E${episode}`,
    }),
  });

const panel = () => screen.getByRole("dialog");

describe("EpisodesSection", () => {
  it("opens the tab being watched, one page at a time", async () => {
    const { user } = renderSection([season(1, [1, 2, 3]), season(2, [1])]);

    expect(seasonTab(2).getAttribute("aria-selected")).toBe("true");
    expect(openRow(2, 2)).toBeTruthy();
    expect(screen.queryByText("1. Episode 1.1")).toBeNull();

    await openSeason(user, 1);
    expect(openRow(1, 1)).toBeTruthy();
    expect(screen.queryByText("1. Episode 2.1")).toBeNull();
  });

  it("opens the first tab of a show not followed", () => {
    renderSection([season(1), season(2)], null);
    expect(seasonTab(1).getAttribute("aria-selected")).toBe("true");
  });

  it("opens the last tab once watched up to date", () => {
    renderSection([season(1, [1, 2, 3]), season(2, [1, 2, 3])]);
    expect(seasonTab(2).getAttribute("aria-selected")).toBe("true");
  });

  it("shows each episode's synopsis, runtime and scores when known", async () => {
    const s = season(1);
    Object.assign(s.episodes[0], {
      overview: "Inès prend la garde.",
      runtimeMin: 48,
      voteAverage: 8.1,
      reviewAverage: 7,
      reviewCount: 2,
    });
    const { user } = renderSection([s]);
    await openSeason(user);

    expect(screen.getByText("Inès prend la garde.")).toBeTruthy();
    expect(screen.getByText(/48 min/)).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(m.media_score_tmdb({ score: scoreLabel(8.1) })),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(m.media_score_loomkeep({ score: scoreLabel(7) })),
      ),
    ).toBeTruthy();
    // Nothing invented for episodes the sources know nothing about.
    expect(screen.getAllByText(/TMDB /)).toHaveLength(1);
  });

  it("marks the next episode watched right away", async () => {
    const { props, user } = renderSection([season(1, [1])]);

    await user.click(markButtons()[0]);

    await waitFor(() =>
      expect(requests).toEqual(["POST /media/episodes/s1e2/watches"]),
    );
    expect(props.reload).toHaveBeenCalled();
  });

  it("offers to catch up on the earlier unwatched episodes", async () => {
    const { user } = renderSection([season(1, [1]), season(2)]);
    await openSeason(user, 2);

    // S2 E2 skips S1 E2, S1 E3 and S2 E1.
    await user.click(markButtons()[1]);
    expect(
      screen.getByText(m.media_catch_up_message({ count: 3 })),
    ).toBeTruthy();
    expect(requests).toEqual([]);

    await user.click(
      screen.getByRole("button", { name: m.media_catch_up_confirm() }),
    );

    await waitFor(() =>
      expect(requests).toEqual(["POST /media/episodes/s2e2/watch-through"]),
    );
  });

  it("stops asking once catching up was declined", async () => {
    const { user } = renderSection([season(1, [1], 4)]);

    await user.click(markButtons()[2]);
    await user.click(
      screen.getByRole("button", { name: m.media_catch_up_cancel() }),
    );
    await waitFor(() =>
      expect(requests).toEqual(["POST /media/episodes/s1e4/watches"]),
    );

    await user.click(markButtons()[1]);

    await waitFor(() =>
      expect(requests).toEqual([
        "POST /media/episodes/s1e4/watches",
        "POST /media/episodes/s1e3/watches",
      ]),
    );
    expect(screen.queryByText(m.media_catch_up_title())).toBeNull();
  });

  it("shows when an episode airs instead of letting it be marked", async () => {
    const upcoming = season(1, [1], 2);
    upcoming.episodes[1].airDate = inDays(5);
    const countdown = upcomingLabel(inDays(5), new Date())!;
    const { user } = renderSection([upcoming]);
    // Up to date with what has aired, so no season opens on its own.
    await openSeason(user);

    expect(screen.getAllByText(countdown).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", {
        name: m.media_mark_watched_code({ code: "S1 E2" }),
      }),
    ).toBeNull();
    // What's announced takes the bar's place, with nothing to mark.
    expect(
      screen.getByText(m.media_next_announced({ code: "S1 E2" })),
    ).toBeTruthy();
  });

  it("walks previous/next across seasons, with nothing past either end", async () => {
    const { user } = renderSection([season(1, [1, 2, 3], 2), season(2, [], 2)]);
    await openSeason(user, 1);
    await user.click(openRow(1, 1));

    const to = (title: RegExp) =>
      within(panel()).queryByRole("button", { name: title });
    expect(to(/Episode 1\.2/)).toBeTruthy();

    await user.click(to(/Episode 1\.2/)!);
    expect(to(/Episode 1\.1/)).toBeTruthy();
    await user.click(to(/Episode 2\.1/)!);

    // Past season 1's last episode comes season 2's first, the list too.
    expect(
      within(panel()).getByRole("heading", { name: /Episode 2\.1/ }),
    ).toBeTruthy();
    expect(seasonTab(2).getAttribute("aria-selected")).toBe("true");

    await user.click(to(/Episode 2\.2/)!);
    expect(to(/Episode 2\.1/)).toBeTruthy();
    expect(to(/Episode 2\.3/)).toBeNull();
  });

  it("rewatches or undoes an episode from its panel", async () => {
    const { user } = renderSection([season(1, [1])]);
    await user.click(openRow(1, 1));

    await user.click(
      within(panel()).getByRole("button", { name: m.media_rewatch() }),
    );
    await user.click(
      within(panel()).getByRole("button", { name: m.media_undo_watch() }),
    );

    await waitFor(() =>
      expect(requests).toEqual([
        "POST /media/episodes/s1e1/watches",
        "DELETE /media/episodes/s1e1/watches",
      ]),
    );
  });

  it("moves on to the next episode once one is marked from its panel", async () => {
    const { user } = renderSection([season(1, [1])]);
    await user.click(openRow(1, 2));

    await user.click(
      within(panel()).getByRole("button", {
        name: m.media_mark_watched_short(),
      }),
    );

    await waitFor(() =>
      expect(requests).toEqual(["POST /media/episodes/s1e2/watches"]),
    );
    expect(
      within(panel()).getByRole("heading", { name: /Episode 1\.3/ }),
    ).toBeTruthy();

    await user.click(
      within(panel()).getByRole("button", { name: /Episode 1\.2/ }),
    );
    expect(
      within(panel()).getByRole("heading", { name: /Episode 1\.2/ }),
    ).toBeTruthy();
  });

  it("steps through episodes with the arrow keys on desktop", async () => {
    layout.compact = false;

    try {
      const { user } = renderSection([season(1, [1])]);
      await user.click(openRow(1, 2));

      await user.keyboard("{ArrowRight}");
      expect(
        within(panel()).getByRole("heading", { name: /Episode 1\.3/ }),
      ).toBeTruthy();

      await user.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(
        within(panel()).getByRole("heading", { name: /Episode 1\.1/ }),
      ).toBeTruthy();
    } finally {
      layout.compact = true;
    }
  });

  it("opens every poster of a season from its own", async () => {
    server.use(
      http.get(apiUrl("/media/tmdb/:id/seasons/:season/images"), () =>
        HttpResponse.json({
          images: [
            "https://image.tmdb.org/t/p/w780/main.jpg",
            "https://image.tmdb.org/t/p/w780/other.jpg",
          ],
        }),
      ),
    );
    const s = season(1, [1]);
    s.coverUrl = "https://image.tmdb.org/t/p/w500/main.jpg";
    const { user } = renderSection([s]);

    await user.click(screen.getByRole("button", { name: m.work_about() }));
    await user.click(
      await screen.findByRole("button", { name: m.media_season_images() }),
    );

    // The poster shown first, then the other one — not the same one twice.
    expect(
      await screen.findByRole("button", { name: m.common_image_next() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.common_image_number({ index: 2 }) }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: m.common_image_number({ index: 3 }),
      }),
    ).toBeNull();
  });

  it("marks the aired episodes of a season from its summary", async () => {
    const { user } = renderSection([season(1, [1])]);

    await user.click(
      screen.getByRole("button", { name: m.media_mark_aired_watched() }),
    );

    await waitFor(() =>
      expect(requests).toEqual(["POST /media/seasons/season1/watches"]),
    );
  });

  it("clears a season's watches at once, with a way back", async () => {
    const { user } = renderSection([season(1, [1, 2, 3])]);
    await openSeason(user);

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(m.media_undo_season()),
      }),
    );

    await waitFor(() =>
      expect(requests).toEqual(["DELETE /media/seasons/season1/watches"]),
    );
    await waitFor(() =>
      expect(toast.items[0]?.message).toBe(m.media_bulk_unwatched_one()),
    );
    toast.selectAction(toast.items[0].id);
    await waitFor(() =>
      expect(undos).toEqual([
        {
          restore: [
            { episodeId: "season1", watchedAt: "2024-03-03T00:00:00.000Z" },
          ],
        },
      ]),
    );
  });

  it("unwatches an episode with a way back to its date", async () => {
    const { user } = renderSection([season(1, [1])]);
    await user.click(openRow(1, 1));

    await user.click(
      within(panel()).getByRole("button", { name: m.media_undo_watch() }),
    );

    await waitFor(() =>
      expect(toast.items[0]?.message).toBe(m.media_bulk_unwatched_one()),
    );
    toast.selectAction(toast.items[0].id);
    await waitFor(() =>
      expect(undos).toEqual([
        {
          restore: [
            { episodeId: "s1e1", watchedAt: "2024-03-03T00:00:00.000Z" },
          ],
        },
      ]),
    );
  });

  it("congratulates once the last episode of a season is watched", async () => {
    const { props, user } = renderSection([season(1, [1, 2])]);
    props.reload.mockImplementation(async () => {
      props.seasons = [season(1, [1, 2, 3])];
    });
    expect(screen.queryByText(m.media_season_finished())).toBeNull();

    await user.click(markButtons()[0]);

    expect(await screen.findByText(m.media_season_finished())).toBeTruthy();
  });

  it("ticks the episode at once, before the server has answered", async () => {
    let answer = () => {};

    const answered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.post(apiUrl("/media/episodes/:id/watches"), async () => {
        await answered;
        return new HttpResponse(null, { status: 201 });
      }),
    );
    const { props, user } = renderSection([season(1, [1])]);

    await user.click(markButtons()[0]);

    expect(watchedTick("S1 E2")).toBeTruthy();
    // The next one can be marked without waiting for this one.
    expect(screen.getByText(m.media_up_next({ code: "S1 E3" }))).toBeTruthy();
    expect(props.reload).not.toHaveBeenCalled();

    answer();
    await waitFor(() => expect(props.reload).toHaveBeenCalledOnce());
  });

  it("ticks every episode caught up on at once", async () => {
    server.use(
      http.post(
        apiUrl("/media/episodes/:id/watch-through"),
        () => new Promise<never>(() => {}),
      ),
    );
    const { user } = renderSection([season(1, [1])]);

    await user.click(markButtons()[1]);
    await user.click(
      screen.getByRole("button", { name: m.media_catch_up_confirm() }),
    );

    expect(watchedTick("S1 E2")).toBeTruthy();
    expect(watchedTick("S1 E3")).toBeTruthy();
  });

  it("takes the tick back and says why when the server refuses", async () => {
    const failure = new ApiError(0, "offline", ErrorCode.NetworkOffline);
    server.use(
      http.post(apiUrl("/media/episodes/:id/watches"), () =>
        HttpResponse.error(),
      ),
    );
    const { props, user } = renderSection([season(1, [1])]);

    await user.click(markButtons()[0]);

    await waitFor(() =>
      expect(toast.items.map((t) => t.message)).toContain(
        resolveApiError(failure),
      ),
    );
    expect(watchedTick("S1 E2")).toBeNull();
    expect(props.reload).not.toHaveBeenCalled();
  });

  it("shows episodes without tracking actions outside the library", async () => {
    const { user } = renderSection([season(1)], null);
    await openSeason(user);

    expect(screen.getByText("1. Episode 1.1")).toBeTruthy();
    expect(screen.queryByText("0/3")).toBeNull();
    expect(
      screen.queryByRole("button", { name: m.media_mark_watched_short() }),
    ).toBeNull();
  });

  it("closes an episode's sheet when its discussion opens in Messages", async () => {
    Object.assign(appConfig, { socialEnabled: true, chatEnabled: true });
    server.use(
      http.get(apiUrl("/comments/:type/:id/count"), () =>
        HttpResponse.json({ count: 0 }),
      ),
    );
    const showWork = vi.spyOn(chat, "showWork").mockImplementation(() => {});

    try {
      const { user } = renderSection([season(1, [1])]);
      await user.click(openRow(1, 1));

      await user.click(
        within(panel()).getByRole("button", {
          name: m.media_comments_title({ target: "S1 E1 · Episode 1.1" }),
        }),
      );

      expect(showWork).toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    } finally {
      Object.assign(appConfig, { socialEnabled: false, chatEnabled: false });
      showWork.mockRestore();
    }
  });

  describe("tabs", () => {
    it("walks the pages with the buttons at their foot", async () => {
      const { user } = renderSection([season(1), season(2)]);

      await user.click(
        screen.getByRole("button", { name: /Saison 2|Season 2|Stagione 2/ }),
      );
      expect(seasonTab(2).getAttribute("aria-selected")).toBe("true");

      await user.click(
        screen.getByRole("button", { name: /Saison 1|Season 1|Stagione 1/ }),
      );
      expect(seasonTab(1).getAttribute("aria-selected")).toBe("true");
    });

    it("cuts a very long season, rendering one slice, its card once", async () => {
      const { user } = renderSection([season(1, [], 250)]);

      expect(screen.getByRole("tab", { name: /^1–100/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /^201–250/ })).toBeTruthy();
      expect(screen.getByText("100. Episode 1.100")).toBeTruthy();
      expect(screen.queryByText("101. Episode 1.101")).toBeNull();
      expect(
        screen.getByText(m.media_episodes_range({ from: "1", to: "100" })),
      ).toBeTruthy();

      await user.click(screen.getByRole("tab", { name: /^101–200/ }));

      expect(screen.getByText("101. Episode 1.101")).toBeTruthy();
      expect(
        screen.getAllByRole("button", {
          name: m.media_mark_aired_watched(),
        }),
      ).toHaveLength(1);
    });

    it("jumps to an episode by number, sharing where it is", async () => {
      const { user } = renderSection([season(1, [], 250)]);

      await user.click(
        screen.getByRole("button", { name: m.media_goto_open() }),
      );
      const field = screen.getByRole("spinbutton");
      await user.clear(field);
      await user.type(field, "212{Enter}");

      expect(await screen.findByText("212. Episode 1.212")).toBeTruthy();
      expect(
        screen
          .getByRole("tab", { name: /^201–250/ })
          .getAttribute("aria-selected"),
      ).toBe("true");
    });

    it("offers nothing to jump with when seasons stay whole", () => {
      renderSection([season(1), season(2)]);
      expect(
        screen.queryByRole("button", { name: m.media_goto_open() }),
      ).toBeNull();
    });
  });

  describe("up next bar", () => {
    const barMark = (code: string) =>
      screen
        .getAllByRole("button", { name: m.media_mark_watched_code({ code }) })
        .find((b) => b.textContent?.trim() === m.media_episode_watched())!;

    it("marks the next episode with no question, then moves on", async () => {
      const { props, user } = renderSection([season(1, [1])]);
      props.reload.mockImplementation(async () => {
        props.seasons = [season(1, [1, 2])];
      });

      await user.click(barMark("S1 E2"));

      await waitFor(() =>
        expect(requests).toEqual(["POST /media/episodes/s1e2/watches"]),
      );
      expect(screen.queryByText(m.media_catch_up_title())).toBeNull();
      expect(
        await screen.findByText(m.media_up_next({ code: "S1 E3" })),
      ).toBeTruthy();
      expect(toast.items).toHaveLength(0);
    });

    it("shows an episode as the reloaded data has it, not as it was marked", async () => {
      const { props, user } = renderSection([season(1, [1])]);
      props.reload.mockImplementation(async () => {
        props.seasons = [season(1, [1])];
      });

      await user.click(barMark("S1 E2"));

      await waitFor(() => expect(props.reload).toHaveBeenCalled());
      await waitFor(() => expect(watchedTick("S1 E2")).toBeNull());
    });

    it("brings the row into view rather than opening its details", async () => {
      const { user } = renderSection([season(1, [1, 2, 3]), season(2)]);
      await openSeason(user, 1);

      await user.click(
        screen.getByRole("button", {
          name: m.media_go_to_code({ code: "S2 E1" }),
        }),
      );

      expect(seasonTab(2).getAttribute("aria-selected")).toBe("true");
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("isn't there on a work not followed", () => {
      renderSection([season(1)], null);
      expect(screen.queryByText(m.media_up_next({ code: "S1 E1" }))).toBeNull();
    });
  });

  describe("watched menu", () => {
    const openMenu = (user: ReturnType<typeof userEvent.setup>, code: string) =>
      user.click(
        screen.getByRole("button", {
          name: `${m.media_episode_watched()} ${code}`,
        }),
      );

    it("offers rewatch and undo, silently", async () => {
      const { user } = renderSection([season(1, [1])]);
      await openMenu(user, "S1 E1");

      expect(screen.getAllByRole("menuitem")).toHaveLength(2);
      await user.click(
        screen.getByRole("menuitem", { name: m.media_rewatch() }),
      );

      await waitFor(() =>
        expect(requests).toEqual(["POST /media/episodes/s1e1/watches"]),
      );
      expect(toast.items).toHaveLength(0);
    });

    it("asks whether a finished show is being rewatched, and starts it from that viewing on yes", async () => {
      const patches: unknown[] = [];
      const watches: unknown[] = [];
      server.use(
        http.post(
          apiUrl("/media/episodes/:id/watches"),
          async ({ request }) => {
            watches.push(await request.json());
            return HttpResponse.json({ id: "again" });
          },
        ),
        http.patch(apiUrl("/media/entries/:id"), async ({ request }) => {
          patches.push(await request.json());
          return HttpResponse.json({});
        }),
      );
      const { user } = renderSection([season(1, [1, 2, 3])], {
        ...ENTRY,
        status: "COMPLETED",
        rewatching: false,
      });
      await openMenu(user, "S1 E1");
      await user.click(
        screen.getByRole("menuitem", { name: m.media_rewatch() }),
      );

      const prompt = await screen.findByRole("dialog", {
        name: m.media_rewatch_prompt_title(),
      });
      await user.click(
        within(prompt).getByRole("button", {
          name: m.media_rewatch_prompt_confirm(),
        }),
      );

      await waitFor(() =>
        expect(patches).toEqual([
          { rewatching: true, rewatchFromWatchId: "again" },
        ]),
      );
      // On purpose: never taken for the first viewing sent twice.
      expect(watches).toEqual([{ again: true }]);
    });

    it("doesn't ask again while a rewatch is on", async () => {
      const { user } = renderSection([season(1, [1, 2, 3])], {
        ...ENTRY,
        status: "WATCHING",
        rewatching: true,
      });
      await openMenu(user, "S1 E1");
      await user.click(
        screen.getByRole("menuitem", { name: m.media_rewatch() }),
      );

      await waitFor(() =>
        expect(requests).toEqual(["POST /media/episodes/s1e1/watches"]),
      );
      expect(
        screen.queryByRole("dialog", { name: m.media_rewatch_prompt_title() }),
      ).toBeNull();
    });

    it("from two viewings, undoes them all with a way back", async () => {
      const s = season(1, [1]);
      s.episodes[0] = episode(1, 1, 3);
      const { user } = renderSection([s]);
      await openMenu(user, "S1 E1");

      await user.click(
        screen.getByRole("menuitem", {
          name: m.media_undo_all_watches({ count: 3 }),
        }),
      );

      await waitFor(() =>
        expect(toast.items[0]?.message).toBe(
          m.media_watches_undone({ count: 3, code: "S1 E1" }),
        ),
      );
      expect(batches).toEqual([{ action: "unwatch", episodeIds: ["s1e1"] }]);

      toast.selectAction(toast.items[0].id);
      await waitFor(() =>
        expect(undos).toEqual([
          {
            restore: [
              { episodeId: "s1e1", watchedAt: "2024-03-03T00:00:00.000Z" },
            ],
          },
        ]),
      );
    });
  });

  describe("selection", () => {
    it("can't be entered by holding a mouse button", async () => {
      renderSection([season(1, [1])]);
      const row = document.getElementById("episode-s1e2")!;

      fireEvent.pointerDown(row, { button: 0, pointerType: "mouse" });
      await new Promise((resolve) => setTimeout(resolve, 600));

      expect(screen.queryByRole("checkbox")).toBeNull();
    });

    const box = (code: string) =>
      screen.getByRole("checkbox", {
        name: m.media_select_episode({ code }),
      });

    async function desktop(run: () => Promise<void>) {
      layout.compact = false;

      try {
        await run();
      } finally {
        layout.compact = true;
      }
    }

    it("enters on a long press, ticking that episode only", async () => {
      renderSection([season(1, [1])]);
      const row = document.getElementById("episode-s1e2")!;

      fireEvent.pointerDown(row, { pointerType: "touch" });
      expect(
        await screen.findByRole(
          "checkbox",
          {
            name: m.media_select_episode({ code: "S1 E2" }),
          },
          { timeout: 1000 },
        ),
      ).toBeTruthy();
      fireEvent.pointerUp(document);

      expect(box("S1 E2").getAttribute("aria-checked")).toBe("true");
      expect(box("S1 E1").getAttribute("aria-checked")).toBe("false");
      expect(screen.getByText(m.media_selection_episodes_one())).toBeTruthy();
    });

    it("ticks by row without opening it, across tabs, and leaves unaired ones out", async () => {
      await desktop(async () => {
        const s = season(1, [], 3);
        s.episodes[2].airDate = inDays(4);
        const { user } = renderSection([s, season(2)]);

        await user.click(box("S1 E1"));
        await user.click(openableRowText("2. Episode 1.2"));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(
          screen.queryByRole("checkbox", {
            name: m.media_select_episode({ code: "S1 E3" }),
          }),
        ).toBeNull();

        await openSeason(user, 2);
        await user.click(box("S2 E1"));

        expect(
          within(
            screen.getByRole("toolbar", {
              name: m.media_selection_toolbar(),
            }),
          ).getByText(m.media_selection_episodes({ count: 3 })),
        ).toBeTruthy();
      });
    });

    it("shift-clicking ticks the whole range", async () => {
      await desktop(async () => {
        const { user } = renderSection([season(1, [], 5)]);

        await user.click(box("S1 E1"));
        await user.keyboard("{Shift>}");
        await user.click(box("S1 E4"));
        await user.keyboard("{/Shift}");

        expect(
          screen.getByText(m.media_selection_episodes({ count: 4 })),
        ).toBeTruthy();
      });
    });

    it("offers only what makes sense for what is ticked", async () => {
      await desktop(async () => {
        const { user } = renderSection([season(1, [1], 3)]);

        await user.click(box("S1 E2"));
        expect(
          screen.getByRole("button", {
            name: m.media_bulk_watch_short(),
          }),
        ).toBeTruthy();
        expect(
          screen.queryByRole("button", {
            name: m.media_bulk_rewatch_short(),
          }),
        ).toBeNull();

        await user.click(box("S1 E1"));
        expect(
          screen.getByRole("button", {
            name: m.media_bulk_rewatch_short(),
          }),
        ).toBeTruthy();
        expect(
          screen.getByRole("button", {
            name: m.media_bulk_unwatch_short(),
          }),
        ).toBeTruthy();
      });
    });

    it("acts once, leaves the mode and offers a way back", async () => {
      await desktop(async () => {
        const { props, user } = renderSection([season(1, [], 3)]);

        await user.click(box("S1 E1"));
        await user.click(box("S1 E2"));
        await user.click(
          screen.getByRole("button", {
            name: m.media_bulk_watch_short(),
          }),
        );

        await waitFor(() =>
          expect(toast.items[0]?.message).toBe(
            m.media_bulk_watched({ count: 2 }),
          ),
        );
        expect(batches).toEqual([
          { action: "watch", episodeIds: ["s1e1", "s1e2"] },
        ]);
        expect(props.reload).toHaveBeenCalled();
        expect(
          screen.queryByText(m.media_selection_episodes({ count: 2 })),
        ).toBeNull();
        expect(screen.queryByText(m.media_catch_up_title())).toBeNull();

        toast.selectAction(toast.items[0].id);
        await waitFor(() =>
          expect(undos).toEqual([{ deleteWatchIds: ["new0", "new1"] }]),
        );
        expect(
          (await screen
            .findByText(m.media_action_undone())
            .catch(() => null)) ?? toast.items.at(-1)?.message,
        ).toBeTruthy();
      });
    });

    it("leaves with its cross, keeping nothing", async () => {
      await desktop(async () => {
        const { user } = renderSection([season(1, [], 3)]);

        await user.click(box("S1 E1"));
        await user.click(
          screen.getAllByRole("button", { name: m.media_selection_exit() })[0],
        );

        expect(box("S1 E1").getAttribute("aria-checked")).toBe("false");
        expect(
          screen.getByText(m.media_up_next({ code: "S1 E1" })),
        ).toBeTruthy();
      });
    });
  });
});

function openableRowText(title: string): HTMLElement {
  return screen.getByText(title);
}

describe("EpisodesSection", () => {
  it("marks an episode from its tick, and undoes it from there", async () => {
    const { user } = renderSection([season(1, [1])]);

    await user.click(markButtons()[0]);
    await waitFor(() =>
      expect(requests).toEqual(["POST /media/episodes/s1e2/watches"]),
    );

    await user.click(
      screen.getByRole("button", {
        name: `${m.media_episode_watched()} S1 E1`,
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: m.media_undo_watch() }),
    );
    await waitFor(() =>
      expect(requests).toContain("DELETE /media/episodes/s1e1/watches"),
    );
  });

  it("says which season is done and offers the rest of the others", async () => {
    const { user } = renderSection([season(1, [1, 2, 3]), season(2, [1])]);

    expect(
      screen.getByRole("tab", {
        name: `${m.common_season()} 2, ${m.work_count_of({ count: 1, total: 3 })}`,
      }),
    ).toBeTruthy();
    expect(screen.getByText(m.media_season_all_seen())).toBeTruthy();

    await user.click(screen.getAllByRole("tab")[0]);
    expect(await screen.findByText(m.media_season_seen())).toBeTruthy();
  });

  it("keeps a season's synopsis folded until asked for", async () => {
    const { user } = renderSection([
      { ...season(1), overview: "Inès prend la garde." },
    ]);

    expect(screen.queryByText("Inès prend la garde.")).toBeNull();
    await user.click(screen.getByRole("button", { name: m.work_about() }));
    expect(await screen.findByText("Inès prend la garde.")).toBeTruthy();
  });

  it("leaves the next episode to the page's button while it is on screen", async () => {
    const props = $state({
      seasons: [season(1, [1])],
      entry: ENTRY,
      mediaType: "SERIES" as const,
      sourceId: "1396",
      reload: vi.fn(async () => {}),
      upNextShown: false,
    });
    renderWithQuery(EpisodesSection, props);
    const bar = m.media_go_to_code({ code: "S1 E2" });

    expect(screen.queryByRole("button", { name: bar })).toBeNull();
    props.upNextShown = true;
    expect(await screen.findByRole("button", { name: bar })).toBeTruthy();
  });

  it("puts the up next bar away at the end of the list on a wide screen", async () => {
    layout.compact = false;
    onTestFinished(() => {
      layout.compact = true;
      vi.unstubAllGlobals();
    });

    let reachEnd = (_atEnd: boolean) => {};

    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          reachEnd = (isIntersecting) =>
            callback(
              [
                { isIntersecting, boundingClientRect: { top: 500 } },
              ] as IntersectionObserverEntry[],
              this as unknown as IntersectionObserver,
            );
        }

        observe() {}
        disconnect() {}
      },
    );
    const bar = { name: m.media_go_to_code({ code: "S1 E2" }) };
    renderWithQuery(EpisodesSection, {
      seasons: [season(1, [1])],
      entry: ENTRY,
      mediaType: "SERIES",
      sourceId: "1",
      reload: vi.fn(),
    });
    await screen.findByRole("button", bar);

    reachEnd(true);
    await waitFor(() => expect(screen.queryByRole("button", bar)).toBeNull());
    reachEnd(false);
    expect(await screen.findByRole("button", bar)).toBeTruthy();
  });

  it("tells the page when a season has just been watched to its end", async () => {
    const onSeasonFinished = vi.fn();
    const props = $state({
      seasons: [season(1, [1, 2])],
      entry: ENTRY,
      mediaType: "SERIES" as const,
      sourceId: "1396",
      reload: vi.fn(async () => {}),
      onSeasonFinished,
    });
    renderWithQuery(EpisodesSection, props);
    expect(onSeasonFinished).not.toHaveBeenCalled();

    props.seasons = [season(1, [1, 2, 3])];
    await waitFor(() => expect(onSeasonFinished).toHaveBeenCalledOnce());
  });

  it("opens an episode on its facts, then steps to its neighbour", async () => {
    const s = season(1, [1], 2);
    s.episodes[0] = {
      ...episode(1, 1, 2),
      overview: "Le pilote.",
      runtimeMin: 48,
    };
    const { user } = renderSection([s]);

    await user.click(
      screen.getByRole("button", {
        name: m.media_episode_open({ code: "S1 E1" }),
      }),
    );

    const dialog = within(panel());
    expect(
      dialog.getByText(m.media_episode_place({ season: 1, episode: 1 })),
    ).toBeTruthy();
    expect(dialog.getByText("48 min")).toBeTruthy();
    expect(dialog.getByText("Le pilote.")).toBeTruthy();
    expect(dialog.getByText(m.media_episode_viewings())).toBeTruthy();
    expect(dialog.getByText(m.media_episode_rewatched())).toBeTruthy();

    await user.click(dialog.getByRole("button", { name: /Episode 1\.2/ }));
    expect(
      await screen.findByRole("heading", { name: /Episode 1\.2/ }),
    ).toBeTruthy();
  });
});
