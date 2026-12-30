import type { PodcastSummaryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import PodcastSearchPanel from "./PodcastSearchPanel.svelte";

const RADIOLAB: PodcastSummaryDto = {
  source: "PODCAST_INDEX",
  sourceId: "guid-1",
  title: "Radiolab",
  author: "WNYC Studios",
  coverUrl: null,
};

const stubLibrary = () =>
  http.get(apiUrl("/podcasts"), () =>
    HttpResponse.json({ items: [], hasMore: false }),
  );

describe("PodcastSearchPanel", () => {
  it("lists the shows found and adds one to listen to", async () => {
    let added: unknown;
    server.use(
      stubLibrary(),
      http.get(apiUrl("/podcasts/search"), () =>
        HttpResponse.json({ results: [RADIOLAB] }),
      ),
      http.put(apiUrl("/podcasts"), async ({ request }) => {
        added = await request.json();
        return HttpResponse.json({});
      }),
    );
    renderWithQuery(PodcastSearchPanel, { query: "radiolab" });

    const link = await screen.findByRole("link", { name: "Radiolab" });
    expect(link.getAttribute("href")).toBe("/app/podcasts/guid-1");
    expect(screen.getByText("WNYC Studios")).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", {
        name: m.chat_work_add({ title: "Radiolab" }),
      }),
    );
    expect(added).toEqual({
      source: "PODCAST_INDEX",
      sourceId: "guid-1",
      status: "LISTENING",
    });
  });

  it("doesn't pass a catalogue outage off as no result", async () => {
    server.use(
      stubLibrary(),
      http.get(apiUrl("/podcasts/search"), () =>
        HttpResponse.json(
          { code: "catalog.provider_unavailable" },
          { status: 502 },
        ),
      ),
    );
    renderWithQuery(PodcastSearchPanel, { query: "radiolab" });

    expect(
      await screen.findByText(m.apierr_catalog_provider_unavailable()),
    ).toBeTruthy();
    expect(screen.queryByText(m.search_podcast_empty())).toBeNull();
  });
});
