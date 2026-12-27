import type { GameDetailDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => ({
  page: {
    params: { id: "1942" },
    url: new URL("http://localhost/app/games/1942"),
  },
}));

const DETAIL: GameDetailDto = {
  source: "IGDB",
  sourceId: "1942",
  title: "Outer Wilds",
  year: 2019,
  coverUrl: null,
  isAdult: false,
  overview: "Un système solaire dans une boucle.",
  backdropUrl: null,
  screenshots: [],
  genres: ["Aventure"],
  platforms: ["PC", "PlayStation 5"],
  releaseDate: "2019-05-28",
  releaseDatePrecision: "DAY",
  upcoming: false,
  website: null,
  stores: [
    { store: "GOG", url: "https://www.gog.com" },
    { store: "STEAM", url: "https://store.steampowered.com" },
  ],
  languages: [],
  similarGames: [],
  developers: [],
  publishers: [],
  developerRefs: [],
  publisherRefs: [],
  gameModes: ["Solo"],
  playerPerspectives: [],
  addons: [],
  otherVersions: [],
  franchises: [],
  ratings: [],
  storyline: null,
  trailerVideoId: null,
  ageRatingImageUrls: [],
  multiplayerModes: [],
  timeToBeat: null,
  commentTargetId: null,
  entry: null,
};

/** The catalog is down: only what the instance stores can answer. */
function renderPage(stored: GameDetailDto | null) {
  server.use(
    http.get(apiUrl("/games/igdb/1942"), () =>
      HttpResponse.json({ code: "PROVIDER_UNAVAILABLE" }, { status: 502 }),
    ),
    http.get(apiUrl("/games/igdb/1942/stored"), () =>
      HttpResponse.json({ detail: stored }),
    ),
    http.get(apiUrl("/*"), () => HttpResponse.json(null)),
  );
  renderWithQuery(Page, {});
}

describe("game page while the catalog is down", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("keeps the stored page, without saying that it doesn't open", async () => {
    renderPage(DETAIL);

    expect(
      await screen.findByRole("heading", { name: DETAIL.title }),
    ).toBeTruthy();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText(m.common_page_error_title())).toBeNull();
  });

  it("says that a page it knows nothing of doesn't open", async () => {
    renderPage(null);

    expect(await screen.findByText(m.common_page_error_title())).toBeTruthy();
  });
});
