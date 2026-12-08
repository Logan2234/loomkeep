import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DiscoverShelfPage from "./+page.svelte";

const item = (sourceId: string) => ({
  source: "TMDB",
  sourceId,
  type: "MOVIE",
  title: `Film ${sourceId}`,
  year: 2026,
  coverUrl: null,
  isAdult: false,
  provider: null,
});

describe("Discovery shelf page", () => {
  beforeEach(() => {
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA"],
    } as unknown as typeof auth.user;
  });
  afterEach(() => {
    auth.user = null;
  });

  it("lists the whole shelf, a title met on two pages once", async () => {
    server.use(
      http.get(apiUrl("/media/discover"), () =>
        HttpResponse.json({
          region: "FR",
          hasServices: false,
          shelves: ["cinema", "trending"],
        }),
      ),
      http.get(apiUrl("/media/discover/cinema"), () =>
        HttpResponse.json({
          items: [item("1"), item("2"), item("1")],
          hasMore: false,
        }),
      ),
      http.get(apiUrl("/media/tracked"), () => HttpResponse.json([])),
    );

    renderWithQuery(DiscoverShelfPage, {
      data: { shelf: "cinema" },
    } as never);

    expect(
      await screen.findByRole("heading", {
        name: m.search_discover_cinema_title(),
      }),
    ).toBeTruthy();
    expect(await screen.findAllByRole("link", { name: "Film 1" })).toHaveLength(
      1,
    );
    expect(screen.getByRole("link", { name: "Film 2" })).toBeTruthy();
  });
});
