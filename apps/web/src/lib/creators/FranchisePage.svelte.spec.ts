import type {
  CreatorWorkDto,
  FranchisePageDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import FranchisePage from "./FranchisePage.svelte";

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

const game = (
  sourceId: string,
  title: string,
  extra: Partial<CreatorWorkDto> = {},
): CreatorWorkDto => ({
  domain: "GAMES",
  type: null,
  sourceId,
  title,
  year: 2017,
  releaseDate: "2017-03-03",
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

const zelda: FranchisePageDto = {
  source: "igdb",
  id: "596",
  name: "The Legend of Zelda",
  coverUrl: null,
  gameCount: 80,
  knownFor: [],
};

describe("FranchisePage", () => {
  it("lists a franchise's games 20 at a time in the chosen order, with the viewer's status", async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get(apiUrl("/creators/igdb/franchise/596"), () =>
        HttpResponse.json(zelda),
      ),
      http.get(apiUrl("/creators/igdb/franchise/596/works"), ({ request }) => {
        const query = new URL(request.url).searchParams;
        requests.push(query);
        return HttpResponse.json(
          query.get("page") === "1"
            ? {
                items: [
                  game("7346", "Breath of the Wild", { status: "COMPLETED" }),
                  game("1026", "Link's Awakening", { versionKind: "REMAKE" }),
                ],
                hasMore: true,
                total: 80,
              }
            : {
                items: [game("1029", "Ocarina of Time")],
                hasMore: false,
                total: 80,
              },
        );
      }),
    );
    renderWithQuery(FranchisePage, { source: "igdb", id: "596" });

    expect(
      await screen.findByRole("heading", { name: "The Legend of Zelda" }),
    ).toBeTruthy();
    expect(screen.getByText(m.creator_count_games({ count: 80 }))).toBeTruthy();
    expect(
      (
        await screen.findByRole("link", { name: "Breath of the Wild" })
      ).getAttribute("href"),
    ).toBe("/app/games/7346");
    expect(
      screen.getByText(m.game_version_kind_remake(), { exact: false }),
    ).toBeTruthy();
    expect(requests[0].get("order")).toBe("known");

    intersect?.();

    expect(
      await screen.findByRole("link", { name: "Ocarina of Time" }),
    ).toBeTruthy();
    expect(requests.at(-1)?.get("page")).toBe("2");
    expect(intersect).toBeNull();
  });

  it("says when IGDB doesn't know the franchise", async () => {
    server.use(
      http.get(apiUrl("/creators/igdb/franchise/99"), () =>
        HttpResponse.json(
          { code: "catalog.franchise_not_found" },
          { status: 404 },
        ),
      ),
    );
    renderWithQuery(FranchisePage, { source: "igdb", id: "99" });

    expect(
      await screen.findByText(m.apierr_catalog_franchise_not_found()),
    ).toBeTruthy();
  });
});
