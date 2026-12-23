import type { MusicDiscographyDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import MusicDiscographySection from "./MusicDiscographySection.svelte";

vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const DAFT_PUNK = "056e4f3e-d505-4dad-8ec1-d04f521cbb56";

const DISCOGRAPHY: MusicDiscographyDto = {
  artist: { source: "musicbrainz", id: DAFT_PUNK, name: "Daft Punk" },
  albums: [
    {
      sourceId: "homework",
      title: "Homework",
      year: 1997,
      coverUrl: null,
      status: "LISTENED",
    },
    {
      sourceId: "discovery",
      title: "Discovery",
      year: 2001,
      coverUrl: null,
      status: null,
    },
    {
      sourceId: "haa",
      title: "Human After All",
      year: 2005,
      coverUrl: null,
      status: null,
    },
  ],
};

afterEach(() => {
  for (const item of toast.items) toast.dismiss(item.id);
});

afterEach(() => applyUiVersion(false));

describe("MusicDiscographySection (MUS-32)", () => {
  it("offers no next album when the one listened to is not a studio album", () => {
    const props = $state({
      discography: DISCOGRAPHY,
      discographyKey: ["library", "music-discography", "MUSICBRAINZ", "alive"],
      sourceId: "alive-1997",
      entryStatus: "TO_LISTEN" as "TO_LISTEN" | "LISTENED",
    });
    renderWithQuery(MusicDiscographySection, props);

    props.entryStatus = "LISTENED";
    flushSync();

    expect(toast.items).toHaveLength(0);
  });

  it("shows the artist's studio albums as a saga, the album on screen counted with its live status", async () => {
    const added = vi.fn();
    server.use(
      http.put(apiUrl("/music"), async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({});
      }),
    );

    renderWithQuery(MusicDiscographySection, {
      discography: DISCOGRAPHY,
      discographyKey: [
        "library",
        "music-discography",
        "MUSICBRAINZ",
        "discovery",
      ],
      sourceId: "discovery",
      entryStatus: "LISTENED",
    });

    expect(screen.getByText(m.music_discography_title())).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Daft Punk" })).toBeTruthy();
    expect(screen.getByText(m.music_discography_done())).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: new RegExp(m.music_discography_all()) })
        .getAttribute("href"),
    ).toBe(`/app/people/musicbrainz/${DAFT_PUNK}`);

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

  it("links the artist's page beside the V2's title", () => {
    applyUiVersion(true);
    renderWithQuery(MusicDiscographySection, {
      discography: DISCOGRAPHY,
      discographyKey: ["discography"],
      sourceId: "discovery",
      entryStatus: null,
    });

    expect(
      screen
        .getByRole("link", { name: m.common_view_all() })
        .getAttribute("href"),
    ).toBe(`/app/people/musicbrainz/${DAFT_PUNK}`);
  });
});
