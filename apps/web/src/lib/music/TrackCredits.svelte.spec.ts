import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import TrackCredits from "./TrackCredits.svelte";

describe("TrackCredits", () => {
  it("lists a track's credits by section, each artist linked to their page", () => {
    renderWithQuery(TrackCredits, {
      credits: [
        {
          role: "PRODUCER",
          detail: null,
          artists: [{ source: "musicbrainz", id: "p-1", name: "Thomas" }],
        },
        {
          role: "VOCALS",
          detail: "lead vocals",
          artists: [{ source: "musicbrainz", id: "v-1", name: "Julian" }],
        },
      ],
    });

    expect(
      screen.getByRole("heading", { name: m.music_credits_production() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: m.music_credits_vocals() }),
    ).toBeTruthy();
    expect(screen.getByText(m.music_credit_lead_vocals())).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Julian" }).getAttribute("href"),
    ).toContain("v-1");
    expect(
      screen.queryByRole("heading", { name: m.music_credits_musicians() }),
    ).toBeNull();
  });
});
