import type {
  CreatorWorkDto,
  StudioPageDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import StudioPage from "./StudioPage.svelte";

vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

// happy-dom's IntersectionObserver never reports an intersection, so the
// infinite-scroll sentinel is driven by hand.
let intersect: (() => void) | null = null;
class FakeIntersectionObserver {
  constructor(private callback: IntersectionObserverCallback) {}
  observe() {
    intersect = () =>
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
  }

  disconnect() {
    intersect = null;
  }
}
vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

const work = (
  sourceId: string,
  title: string,
  extra: Partial<CreatorWorkDto> = {},
): CreatorWorkDto => ({
  domain: "MEDIA",
  type: "MOVIE",
  sourceId,
  title,
  year: 2016,
  releaseDate: "2016-10-21",
  coverUrl: null,
  isAdult: false,
  jobs: [],
  character: null,
  episodeCount: null,
  genreIds: [],
  upcoming: false,
  kind: "WORK",
  editionCount: null,
  series: null,
  versionKind: null,
  status: null,
  ...extra,
});

const a24: StudioPageDto = {
  source: "tmdb",
  kind: "COMPANY",
  id: "41077",
  name: "A24",
  logoUrl: null,
  description: null,
  headquarters: "New York City, New York",
  country: "US",
  homepage: "https://a24films.com",
  parent: null,
  movieCount: 177,
  seriesCount: 48,
  developedCount: 0,
  publishedCount: 0,
  foundedYear: null,
  knownFor: [],
};

describe("StudioPage", () => {
  it("lists a company's films best known first, 20 at a time, with the viewer's status", async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get(apiUrl("/creators/tmdb/company/41077"), () =>
        HttpResponse.json(a24),
      ),
      http.get(apiUrl("/creators/tmdb/company/41077/works"), ({ request }) => {
        const query = new URL(request.url).searchParams;
        requests.push(query);
        const page = Number(query.get("page"));
        return HttpResponse.json(
          page === 1
            ? {
                items: [
                  work("545611", "Everything Everywhere All at Once", {
                    status: "COMPLETED",
                  }),
                  work("376867", "Moonlight"),
                ],
                hasMore: true,
                total: 177,
              }
            : {
                items: [work("503919", "The Lighthouse")],
                hasMore: false,
                total: 177,
              },
        );
      }),
    );
    renderWithQuery(StudioPage, {
      kind: "COMPANY",
      source: "tmdb",
      id: "41077",
    });

    expect(await screen.findByRole("heading", { name: "A24" })).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: `${m.media_movies()} · 177` }),
    ).toBeTruthy();
    expect(
      (await screen.findByRole("link", { name: "Moonlight" })).getAttribute(
        "href",
      ),
    ).toBe("/app/media/movie/376867");
    expect(requests[0].get("type")).toBe("MOVIE");
    expect(requests[0].get("order")).toBe("known");

    intersect?.();

    expect(
      await screen.findByRole("link", { name: "The Lighthouse" }),
    ).toBeTruthy();
    expect(requests.at(-1)?.get("page")).toBe("2");
    // The last page is in: the sentinel is gone.
    expect(intersect).toBeNull();
  });

  it("shows a network's series without tabs", async () => {
    server.use(
      http.get(apiUrl("/creators/tmdb/network/49"), () =>
        HttpResponse.json({
          ...a24,
          kind: "NETWORK",
          id: "49",
          name: "HBO",
          movieCount: 0,
          seriesCount: 382,
          developedCount: 0,
          publishedCount: 0,
          foundedYear: null,
        }),
      ),
      http.get(apiUrl("/creators/tmdb/network/49/works"), () =>
        HttpResponse.json({
          items: [work("1399", "Game of Thrones", { type: "SERIES" })],
          hasMore: false,
          total: 382,
        }),
      ),
    );
    renderWithQuery(StudioPage, { kind: "NETWORK", source: "tmdb", id: "49" });

    expect(
      await screen.findByRole("link", { name: "Game of Thrones" }),
    ).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(
      screen.getByText(m.creator_count_series({ count: 382 })),
    ).toBeTruthy();
  });

  it("lists a game company's developed games, then its published ones, each with its version kind", async () => {
    const roles: (string | null)[] = [];
    server.use(
      http.get(apiUrl("/creators/igdb/company/1012"), () =>
        HttpResponse.json({
          ...a24,
          source: "igdb",
          id: "1012",
          name: "FromSoftware",
          headquarters: null,
          country: "JP",
          movieCount: 0,
          seriesCount: 0,
          developedCount: 103,
          publishedCount: 74,
          foundedYear: 1986,
          parent: { source: "igdb", id: "9", name: "Kadokawa Corporation" },
        } satisfies StudioPageDto),
      ),
      http.get(apiUrl("/creators/igdb/company/1012/works"), ({ request }) => {
        const role = new URL(request.url).searchParams.get("role");
        roles.push(role);
        const game = (sourceId: string, title: string, extra = {}) =>
          work(sourceId, title, { domain: "GAMES", type: null, ...extra });
        return HttpResponse.json({
          items:
            role === "DEVELOPED"
              ? [
                  game("119133", "Elden Ring", { status: "COMPLETED" }),
                  game("1336", "Dark Souls Remastered", {
                    versionKind: "REMASTER",
                  }),
                ]
              : [game("2155", "Echo Night")],
          hasMore: false,
          total: role === "DEVELOPED" ? 103 : 74,
        });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(StudioPage, {
      kind: "COMPANY",
      source: "igdb",
      id: "1012",
    });

    expect(
      await screen.findByText(m.creator_studio_game_company()),
    ).toBeTruthy();
    expect(screen.getByText(m.creator_founded())).toBeTruthy();
    expect(
      (await screen.findByRole("link", { name: "Elden Ring" })).getAttribute(
        "href",
      ),
    ).toBe("/app/games/119133");
    expect(screen.getByText(m.game_version_kind_remaster())).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Kadokawa Corporation" })
        .getAttribute("href"),
    ).toBe("/app/studios/igdb/9");

    await user.click(
      screen.getByRole("tab", {
        name: `${m.creator_games_published()} · 74`,
      }),
    );

    expect(
      await screen.findByRole("link", { name: "Echo Night" }),
    ).toBeTruthy();
    expect(roles).toEqual(["DEVELOPED", "PUBLISHED"]);
    expect(screen.getByText(m.datasource_igdb_notice())).toBeTruthy();
  });

  it("lays out the V2 page with the studio's details and links", async () => {
    applyUiVersion(true);
    server.use(
      http.get(apiUrl("/creators/tmdb/company/41077"), () =>
        HttpResponse.json(a24),
      ),
      http.get(apiUrl("/creators/tmdb/company/41077/works"), () =>
        HttpResponse.json({
          items: [work("1", "Moonlight", { status: "PLANNED" })],
          page: 1,
          hasMore: false,
        }),
      ),
    );
    renderWithQuery(StudioPage, {
      kind: "COMPANY",
      source: "tmdb",
      id: "41077",
    });

    expect(await screen.findByRole("heading", { name: "A24" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: "Moonlight" })).toBeTruthy();
    expect(screen.getByText(m.media_status_planned())).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: new RegExp(m.media_official_site()) })
        .getAttribute("href"),
    ).toBe("https://a24films.com");
    applyUiVersion(false);
  });
});
