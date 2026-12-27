import type { MusicSummaryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import MusicSearchPanel from "./MusicSearchPanel.svelte";

const album = (
  sourceId: string,
  title: string,
  albumType: string | null,
): MusicSummaryDto => ({
  source: "MUSICBRAINZ",
  sourceId,
  title,
  artists: ["Daft Punk"],
  year: 2001,
  coverUrl: null,
  albumType,
});

function stubSearch(results: MusicSummaryDto[]) {
  server.use(
    http.get(apiUrl("/music/search"), () => HttpResponse.json({ results })),
    http.get(apiUrl("/music"), () =>
      HttpResponse.json({ items: [], hasMore: false }),
    ),
  );
}

describe("MusicSearchPanel", () => {
  it("keeps singles behind a toggle and badges what is not an album", async () => {
    stubSearch([
      album("rg1", "Discovery", "Album"),
      album("rg2", "Alive EP", "EP"),
      album("rg3", "One More Time", "Single"),
    ]);
    renderWithQuery(MusicSearchPanel, { query: "daft" });

    expect(await screen.findByRole("link", { name: "Discovery" })).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`^${m.music_album_type_ep()}`)),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "One More Time" })).toBeNull();

    await userEvent.click(
      screen.getByRole("button", {
        name: m.search_music_show_singles({ count: 1 }),
      }),
    );

    expect(screen.getByRole("link", { name: "One More Time" })).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`^${m.music_album_type_single()}`)),
    ).toBeTruthy();
  });
});
