import type {
  LibraryArtistDto,
  LibraryArtistsDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import MusicArtistsView from "./MusicArtistsView.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const modeSwitch = createRawSnippet(() => ({ render: () => "<span></span>" }));

const album = (sourceId: string, title: string, year: number) => ({
  sourceId,
  title,
  year,
  coverUrl: null,
  status: null,
});

const artist = (
  name: string,
  studio: LibraryArtistDto["studio"],
): LibraryArtistDto => ({
  id: `${name}-id`,
  name,
  sortName: name,
  inLibrary: 3,
  coverUrls: [],
  lastActivityAt: "2026-12-17T00:00:00.000Z",
  studio,
});

const ARTISTS: LibraryArtistsDto = {
  catalog: true,
  artists: [
    artist("Daft Punk", {
      total: 4,
      listened: 2,
      listening: null,
      next: album("haa", "Human After All", 2005),
    }),
    artist("Billie Eilish", {
      total: 3,
      listened: 3,
      listening: null,
      next: null,
    }),
    artist("Justice", { total: 0, listened: 0, listening: null, next: null }),
  ],
};

describe("MusicArtistsView (MUS-32)", () => {
  it("sorts artists into in progress, up to date and the others, and adds the next album", async () => {
    const added = vi.fn();
    server.use(
      http.get(apiUrl("/music/artists"), () => HttpResponse.json(ARTISTS)),
      http.put(apiUrl("/music"), async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({});
      }),
    );

    renderWithQuery(MusicArtistsView, { modeSwitch });

    const inProgress = await screen.findByRole("list", {
      name: m.media_sagas_in_progress(),
    });
    expect(within(inProgress).getByText("Daft Punk")).toBeTruthy();
    expect(
      within(inProgress).getByText(
        m.media_sagas_next({ title: "Human After All" }),
        { exact: false },
      ),
    ).toBeTruthy();
    expect(
      within(
        screen.getByRole("list", { name: m.music_artists_up_to_date() }),
      ).getByText("Billie Eilish"),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: /Justice/ })).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", {
        name: m.music_discography_add_label({ title: "Human After All" }),
      }),
    );
    await waitFor(() =>
      expect(added).toHaveBeenCalledWith({
        source: "MUSICBRAINZ",
        sourceId: "haa",
        status: "TO_LISTEN",
      }),
    );
  });

  it("says why there is no progress without the local catalog", async () => {
    server.use(
      http.get(apiUrl("/music/artists"), () =>
        HttpResponse.json({
          catalog: false,
          artists: [artist("Daft Punk", null)],
        }),
      ),
    );

    renderWithQuery(MusicArtistsView, { modeSwitch });

    expect(await screen.findByText(m.music_artists_no_catalog())).toBeTruthy();
    expect(screen.getByRole("link", { name: /Daft Punk/ })).toBeTruthy();
  });

  it("finds a name by its plain letters, ø and ł included", async () => {
    server.use(
      http.get(apiUrl("/music/artists"), () =>
        HttpResponse.json({
          catalog: true,
          artists: [
            artist("Malmø Orkestra", null),
            artist("Łona", null),
            artist("Daft Punk", null),
          ],
        }),
      ),
    );
    renderWithQuery(MusicArtistsView, { modeSwitch });
    await screen.findByText("Daft Punk");
    const search = screen.getByLabelText(m.library_filter_placeholder());

    layout.compact = false;
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(search);

    await userEvent.type(search, "malmo");
    expect(screen.getByText("Malmø Orkestra")).toBeTruthy();
    expect(screen.queryByText("Daft Punk")).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, "lona");
    expect(screen.getByText("Łona")).toBeTruthy();
  });

  it("keeps the other artists' add buttons free while one album is added", async () => {
    server.use(
      http.get(apiUrl("/music/artists"), () =>
        HttpResponse.json({
          catalog: true,
          artists: [
            ARTISTS.artists[0],
            artist("Justice", {
              total: 3,
              listened: 1,
              listening: null,
              next: album("cross", "Cross", 2007),
            }),
          ],
        }),
      ),
      http.put(apiUrl("/music"), () => new Promise<never>(() => {})),
    );
    renderWithQuery(MusicArtistsView, { modeSwitch });

    await userEvent.click(
      await screen.findByRole("button", {
        name: m.music_discography_add_label({ title: "Human After All" }),
      }),
    );

    await waitFor(() =>
      expect(
        screen
          .getByRole("button", {
            name: m.music_discography_add_label({ title: "Human After All" }),
          })
          .hasAttribute("disabled"),
      ).toBe(true),
    );
    expect(
      screen
        .getByRole("button", {
          name: m.music_discography_add_label({ title: "Cross" }),
        })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it("keeps the marks that change a non-Latin name", async () => {
    server.use(
      http.get(apiUrl("/music/artists"), () =>
        HttpResponse.json({
          catalog: true,
          artists: [artist("がらくた", null), artist("からくり", null)],
        }),
      ),
    );
    renderWithQuery(MusicArtistsView, { modeSwitch });
    await screen.findByText("がらくた");

    await userEvent.type(
      screen.getByLabelText(m.library_filter_placeholder()),
      "から",
    );

    expect(screen.getByText("からくり")).toBeTruthy();
    expect(screen.queryByText("がらくた")).toBeNull();
  });

  it("shows the V2's tiles with what was heard, and still adds the next album", async () => {
    applyUiVersion(true);
    onTestFinished(() => applyUiVersion(false));
    const added = vi.fn();
    server.use(
      http.get(apiUrl("/music/artists"), () => HttpResponse.json(ARTISTS)),
      http.put(apiUrl("/music"), async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({});
      }),
    );
    renderWithQuery(MusicArtistsView, { modeSwitch });

    const inProgress = await screen.findByRole("list", {
      name: m.media_sagas_in_progress(),
    });
    expect(
      within(inProgress).getByText(
        m.music_artist_progress_many({ listened: 2, total: 4 }),
      ),
    ).toBeTruthy();

    await userEvent.click(
      within(inProgress).getByRole("button", {
        name: m.music_discography_add_label({ title: "Human After All" }),
      }),
    );
    await waitFor(() => expect(added).toHaveBeenCalledOnce());
  });
});
