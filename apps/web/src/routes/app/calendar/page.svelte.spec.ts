import type {
  CalendarEntryDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CalendarPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

function upcoming(
  entryId: string,
  title: string,
  episodeNumber: number,
  days: number,
  overrides: Partial<CalendarEntryDto> = {},
): CalendarEntryDto {
  return {
    mediaItem: {
      id: `media-${entryId}`,
      type: "SERIES",
      title,
      coverUrl: null,
      canonicalSource: "TMDB",
      sourceId: `src-${entryId}`,
      runtimeMin: null,
      releaseYear: null,
    },
    game: null,
    album: null,
    entryId,
    episodeAlertsMuted: false,
    episodesBehind: 0,
    seasonNumber: 1,
    episodeNumber,
    episodeTitle: null,
    airDate: inDays(days),
    ...overrides,
  };
}

function serveCalendar(entries: CalendarEntryDto[]) {
  server.use(
    http.get(apiUrl("/library/calendar"), () => HttpResponse.json(entries)),
  );
}

let patched: { id: string; body: unknown }[];

beforeEach(() => {
  visit("/app/calendar");
  patched = [];
  server.use(
    http.get(apiUrl("/ee/status"), () => HttpResponse.json({ active: true })),
    http.get(apiUrl("/library/calendar"), () =>
      HttpResponse.json([
        upcoming("e1", "Lanterns", 7, 1),
        upcoming("e2", "Futurama", 10, 1),
        upcoming("e1", "Lanterns", 8, 8),
      ]),
    ),
    http.patch(apiUrl("/media/entries/:id"), async ({ request, params }) => {
      patched.push({ id: String(params.id), body: await request.json() });
      return HttpResponse.json({});
    }),
  );
});

afterEach(() => {
  auth.user = null;
});

describe("calendar page", () => {
  it.each([true, false])(
    "keeps video tabs together when games first is %s",
    async (gamesFirst) => {
      auth.user = {
        domainOrder: gamesFirst ? ["GAMES", "MEDIA"] : ["MEDIA", "GAMES"],
      } as UserDto;
      serveCalendar([
        upcoming("e1", "Lanterns", 1, 1),
        upcoming("g1", "Future game", 0, 1, {
          mediaItem: null,
          game: {
            id: "g1",
            title: "Future game",
            coverUrl: null,
            canonicalSource: "IGDB",
            sourceId: "1",
            releaseYear: null,
          },
        }),
      ]);
      renderWithQuery(CalendarPage, {});
      await screen.findByRole("link", { name: /Future game/ });
      const video = [
        `${m.calendar_filter_series()} (1)`,
        `${m.calendar_filter_anime()} (0)`,
        `${m.media_movie()} (0)`,
      ];
      const game = `${m.common_Games()} (1)`;
      const chips = screen.getByRole("group", {
        name: m.calendar_filter_label(),
      });
      expect(
        within(chips)
          .getAllByRole("button")
          .map((chip) => chip.textContent?.trim()),
      ).toEqual([
        ...(gamesFirst ? [game, ...video] : [...video, game]),
        `${m.calendar_alerts_muted()} (0)`,
      ]);
    },
  );

  it("shows a movie release and toggles its opt-in instead of episode muting", async () => {
    serveCalendar([
      upcoming("movie-1", "Future movie", 0, 1, {
        mediaItem: {
          id: "m1",
          type: "MOVIE",
          title: "Future movie",
          coverUrl: null,
          canonicalSource: "TMDB",
          sourceId: "1",
          runtimeMin: null,
          releaseYear: null,
        },
        seasonNumber: null,
        episodeNumber: null,
        episodeAlertsMuted: true,
        releaseRegion: "FR",
        releaseType: "cinema",
      }),
    ]);
    renderWithQuery(CalendarPage, {});
    const button = await screen.findByRole("button", {
      name: m.media_movie_reminder_enable(),
    });
    expect(screen.getByText(`${m.media_release_cinema()} · FR`)).toBeTruthy();
    expect(screen.queryByText("SnullEnull")).toBeNull();
    await userEvent.setup().click(button);
    await waitFor(() =>
      expect(patched).toEqual([
        { id: "movie-1", body: { movieReleaseAlertsEnabled: true } },
      ]),
    );
    expect(
      await screen.findByRole("button", {
        name: m.media_movie_reminder_cancel(),
      }),
    ).toBeTruthy();
  });
  it("lists a game dated to a month and opts into its reminder on the game entry", async () => {
    const gamePatches: { id: string; body: unknown }[] = [];
    server.use(
      http.patch(apiUrl("/games/entries/:id"), async ({ request, params }) => {
        gamePatches.push({ id: String(params.id), body: await request.json() });
        return HttpResponse.json({});
      }),
    );
    serveCalendar([
      upcoming("game-1", "Kingdom Hearts IV", 0, 1, {
        mediaItem: null,
        game: {
          id: "g1",
          title: "Kingdom Hearts IV",
          coverUrl: null,
          canonicalSource: "IGDB",
          sourceId: "113112",
          releaseYear: null,
        },
        seasonNumber: null,
        episodeNumber: null,
        episodeAlertsMuted: true,
        releasePrecision: "MONTH",
      }),
    ]);
    renderWithQuery(CalendarPage, {});

    const button = await screen.findByRole("button", {
      name: m.media_movie_reminder_enable(),
    });
    expect(screen.getByText(m.calendar_game_this_month())).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Kingdom Hearts IV/ })
        .getAttribute("href"),
    ).toBe("/app/games/113112");
    await userEvent.setup().click(button);
    await waitFor(() =>
      expect(gamePatches).toEqual([
        { id: "game-1", body: { releaseAlertsEnabled: true } },
      ]),
    );
    expect(patched).toEqual([]);
  });

  it("lists an album by its artists and opts into its reminder on the music entry (MUS-34)", async () => {
    const musicPatches: { id: string; body: unknown }[] = [];
    server.use(
      http.patch(apiUrl("/music/entries/:id"), async ({ request, params }) => {
        musicPatches.push({
          id: String(params.id),
          body: await request.json(),
        });
        return HttpResponse.json({});
      }),
    );
    serveCalendar([
      upcoming("album-1", "Discovery", 0, 1, {
        mediaItem: null,
        album: {
          id: "m1",
          sourceId: "mbid-1",
          title: "Discovery",
          artists: ["Daft Punk"],
          coverUrl: null,
        },
        seasonNumber: null,
        episodeNumber: null,
        episodeAlertsMuted: true,
        releasePrecision: "DAY",
      }),
    ]);
    renderWithQuery(CalendarPage, {});

    const button = await screen.findByRole("button", {
      name: m.media_movie_reminder_enable(),
    });
    expect(screen.getByText("Daft Punk")).toBeTruthy();
    expect(screen.getByText(m.music_album())).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Discovery/ }).getAttribute("href"),
    ).toBe("/app/music/mbid-1");
    await userEvent.setup().click(button);
    await waitFor(() =>
      expect(musicPatches).toEqual([
        { id: "album-1", body: { releaseAlertsEnabled: true } },
      ]),
    );
    expect(patched).toEqual([]);
  });

  it("greys the bells out while no release summary is on", async () => {
    auth.user = {
      id: "u1",
      notifyEmail: "DISABLED",
      notifyPush: "DISABLED",
    } as UserDto;
    renderWithQuery(CalendarPage, {});

    const bells = await screen.findAllByRole("button", {
      name: m.calendar_mute_series({ title: "Lanterns" }),
    });
    expect(bells.every((bell) => (bell as HTMLButtonElement).disabled)).toBe(
      true,
    );
  });

  it("mutes the whole series from any one of its episodes", async () => {
    renderWithQuery(CalendarPage, {});
    const user = userEvent.setup();

    const muteLanterns = await screen.findAllByRole("button", {
      name: m.calendar_mute_series({ title: "Lanterns" }),
    });
    expect(muteLanterns).toHaveLength(2);

    await user.click(muteLanterns[0]);

    await waitFor(() =>
      expect(
        screen.getAllByRole("button", {
          name: m.calendar_unmute_series({ title: "Lanterns" }),
        }),
      ).toHaveLength(2),
    );
    expect(patched).toEqual([{ id: "e1", body: { episodeAlertsMuted: true } }]);
    // Another show's episode is left alone.
    expect(
      screen.getAllByRole("button", {
        name: m.calendar_mute_series({ title: "Futurama" }),
      }),
    ).toHaveLength(1);
  });

  it("shows today's episodes in rows, with the show's backlog", async () => {
    serveCalendar([
      upcoming("e1", "Lanterns", 7, 0, { episodesBehind: 3 }),
      upcoming("e2", "Futurama", 10, 1),
    ]);
    renderWithQuery(CalendarPage, {});

    expect(await screen.findByText(m.calendar_tonight())).toBeTruthy();
    expect(screen.getByText(m.calendar_catch_up({ count: 3 }))).toBeTruthy();
  });

  it("says a work is muted", async () => {
    serveCalendar([
      upcoming("e2", "Andor", 1, 2, { episodeAlertsMuted: true }),
    ]);
    renderWithQuery(CalendarPage, {});

    await screen.findByRole("link", { name: /Andor/ });
    expect(screen.getByText(m.calendar_alerts_muted())).toBeTruthy();
  });

  it("offers the calendar subscription from the header's menu", async () => {
    renderWithQuery(CalendarPage, {});
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: m.common_more_actions() }),
    );

    expect(
      screen.getByRole("menuitem", {
        name: new RegExp(m.calendar_subscribe_button()),
      }),
    ).toBeTruthy();
  });

  it("switches to the premieres on the same page, linkable", async () => {
    server.use(
      http.get(apiUrl("/media/premieres"), () => HttpResponse.json([])),
      http.get(apiUrl("/media/tracked"), () => HttpResponse.json([])),
    );
    renderWithQuery(CalendarPage, {});
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("tab", {
        name: new RegExp(m.calendar_view_premieres()),
      }),
    );

    expect(goto).toHaveBeenCalledWith("?view=premieres");
    await screen.findByText(m.calendar_premieres_empty());
    expect(
      screen
        .getByRole("tab", { name: new RegExp(m.calendar_view_premieres()) })
        .getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("narrows the list with a filter chip and shows everything again once it is off", async () => {
    serveCalendar([
      upcoming("e1", "Lanterns", 7, 1, { episodeAlertsMuted: true }),
      upcoming("e2", "Futurama", 10, 1),
    ]);
    renderWithQuery(CalendarPage, {});
    const user = userEvent.setup();

    await screen.findByRole("button", {
      name: m.calendar_mute_series({ title: "Futurama" }),
    });
    const mutedChip = screen.getByRole("button", {
      name: `${m.calendar_alerts_muted()} (1)`,
    });
    await user.click(mutedChip);

    await waitFor(() =>
      expect(
        screen.queryByRole("button", {
          name: m.calendar_mute_series({ title: "Futurama" }),
        }),
      ).toBeNull(),
    );
    expect(
      screen.getByRole("button", {
        name: m.calendar_unmute_series({ title: "Lanterns" }),
      }),
    ).toBeTruthy();

    await user.click(mutedChip);
    await screen.findByRole("button", {
      name: m.calendar_mute_series({ title: "Futurama" }),
    });
  });

  it("lists only the days something airs, the strip keeping the week", async () => {
    renderWithQuery(CalendarPage, {});

    const strip = await screen.findByRole("navigation", {
      name: m.calendar_week_strip(),
    });
    expect(strip.children).toHaveLength(7);
    // e1 and e2 air tomorrow: the only link in the strip.
    expect(strip.querySelectorAll("a")).toHaveLength(1);
    expect(document.querySelectorAll("section[id]")).toHaveLength(2);
  });
});

describe("calendar page in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("counts the week, and leads each day of it to its section", async () => {
    renderWithQuery(CalendarPage, {});

    expect(
      await screen.findByText(m.calendar_week_many({ count: 2 })),
    ).toBeTruthy();
    const strip = screen.getByRole("navigation", {
      name: m.calendar_week_strip(),
    });
    const [day] = within(strip).getAllByRole("link");
    const target = document.querySelector(day.getAttribute("href")!)!;
    expect(target.textContent).toContain("Lanterns");
    expect(target.textContent).toContain(
      m.calendar_season_episode({ season: 1, episode: 7 }),
    );
  });

  it("offers the filters the calendar can fill, and All to drop them", async () => {
    serveCalendar([
      upcoming("e1", "Lanterns", 7, 1),
      upcoming("e2", "Futurama", 10, 1, { episodeAlertsMuted: true }),
    ]);
    renderWithQuery(CalendarPage, {});

    await userEvent.click(
      await screen.findByRole("button", { name: m.calendar_alerts_muted() }),
    );
    expect(screen.queryByRole("link", { name: "Lanterns" })).toBeNull();
    expect(screen.queryByRole("button", { name: m.media_movies() })).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: m.search_tab_all() }),
    );
    expect(await screen.findByRole("link", { name: "Lanterns" })).toBeTruthy();
  });

  it("mutes a show from its bell", async () => {
    renderWithQuery(CalendarPage, {});
    const [bell] = await screen.findAllByRole("button", {
      name: m.calendar_mute_series({ title: "Lanterns" }),
    });
    await userEvent.click(bell);

    await waitFor(() =>
      expect(patched).toEqual([
        { id: "e1", body: { episodeAlertsMuted: true } },
      ]),
    );
  });
});
