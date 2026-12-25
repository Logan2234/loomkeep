import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import type { Component } from "svelte";
import { describe, expect, it, vi } from "vitest";
import BabelioPage from "./babelio/+page.svelte";
import CsvPage from "./csv/+page.svelte";
import GoodreadsPage from "./goodreads/+page.svelte";
import ImdbPage from "./imdb/+page.svelte";
import LetterboxdPage from "./letterboxd/+page.svelte";
import ListenBrainzPage from "./listenbrainz/+page.svelte";
import MyAnimeListPage from "./myanimelist/+page.svelte";
import OpmlPage from "./opml/+page.svelte";
import StoryGraphPage from "./storygraph/+page.svelte";
import TmdbPage from "./tmdb/+page.svelte";
import TraktPage from "./trakt/+page.svelte";
import TvTimePage from "./tvtime/+page.svelte";

vi.mock("#lib/realtime/socket.js", () => ({
  socket: { on: vi.fn(), off: vi.fn() },
  onRealtimeEvent: vi.fn(() => () => {}),
}));

// Each intro is a link to the source's export page followed by its hint,
// whole: no sentence stitched from fragments that say the same thing twice.
const INTROS: [string, Component, string, string][] = [
  [
    "Trakt",
    TraktPage,
    m.settings_import_trakt_intro(),
    ` ${m.settings_import_trakt_hint()}`,
  ],
  [
    "Letterboxd",
    LetterboxdPage,
    m.settings_import_letterboxd_intro(),
    `. ${m.settings_import_letterboxd_hint()}`,
  ],
  [
    "IMDb",
    ImdbPage,
    m.settings_import_imdb_intro(),
    `. ${m.settings_import_imdb_hint()}`,
  ],
  [
    "TMDB",
    TmdbPage,
    m.settings_import_tmdb_intro(),
    `. ${m.settings_import_tmdb_hint()}`,
  ],
  [
    "MyAnimeList",
    MyAnimeListPage,
    m.settings_import_myanimelist_intro(),
    `. ${m.settings_import_myanimelist_hint()}`,
  ],
  [
    "StoryGraph",
    StoryGraphPage,
    m.settings_import_storygraph_intro(),
    ` ${m.settings_import_storygraph_hint()}`,
  ],
  [
    "Goodreads",
    GoodreadsPage,
    m.settings_import_goodreads_intro(),
    ` ${m.settings_import_goodreads_hint()}`,
  ],
  [
    "Babelio",
    BabelioPage,
    m.settings_import_babelio_intro(),
    ` ${m.settings_import_babelio_hint()} ${m.settings_import_babelio_limits()}`,
  ],
  [
    "ListenBrainz",
    ListenBrainzPage,
    m.settings_import_listenbrainz_intro(),
    ` ${m.settings_import_listenbrainz_hint()}`,
  ],
  [
    "OPML",
    OpmlPage,
    m.settings_import_opml_intro(),
    ` ${m.settings_import_opml_hint()}`,
  ],
];

describe("import intros", () => {
  it.each(INTROS)(
    "%s reads as its link, then its hint",
    (_name, page, link, rest) => {
      renderWithQuery(page, {});

      const anchor = screen.getByRole("link", { name: link });
      const intro = anchor.parentElement!.textContent!.replace(/\s+/g, " ");

      expect(intro.trim()).toBe(`${link}${rest}`);
    },
  );

  // TV Time has shut down: its export page is gone, only the archive remains.
  it("TV Time says it has closed and links nowhere", () => {
    renderWithQuery(TvTimePage, {});

    expect(screen.getByText(m.settings_import_tvtime_hint())).toBeTruthy();
    expect(
      screen
        .queryAllByRole("link")
        .filter((a) => /tvtime/.test(a.getAttribute("href") ?? "")),
    ).toEqual([]);
  });

  // Loomkeep's own format has no export page to link to: its template is.
  it("CSV offers its template instead of a link", async () => {
    renderWithQuery(CsvPage, {});

    expect(screen.getByText(m.settings_import_csv_hint())).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.settings_import_csv_template() }),
    ).toBeTruthy();
  });
});
