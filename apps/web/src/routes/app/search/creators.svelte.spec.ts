import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { readRecentSearches } from "#lib/search/recent-searches.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const creator = (
  over: Partial<CreatorSearchHitDto> & Pick<CreatorSearchHitDto, "name">,
): CreatorSearchHitDto => ({
  source: "tmdb",
  id: "1",
  kind: "PERSON",
  imageUrl: null,
  covers: [],
  role: null,
  knownFor: [],
  country: null,
  developer: false,
  publisher: false,
  strong: true,
  ...over,
});

const VILLENEUVE = creator({
  id: "137427",
  name: "Denis Villeneuve",
  role: "DIRECTING",
  knownFor: ["Premier Contact"],
});
const FROMSOFTWARE = creator({
  source: "igdb",
  id: "1012",
  kind: "STUDIO",
  name: "FromSoftware",
  developer: true,
  publisher: true,
  country: "JP",
});
const ZELDA = creator({
  source: "igdb",
  id: "596",
  kind: "FRANCHISE",
  name: "The Legend of Zelda",
  covers: [
    "https://img/botw.jpg",
    "https://img/totk.jpg",
    "https://img/oot.jpg",
  ],
});
const GILLES = creator({
  id: "763390",
  name: "Gilles Villeneuve",
  strong: false,
});

const work = (title: string) => ({
  kind: "MOVIE",
  title,
  imageUrl: null,
  href: `/app/media/movie/${title}`,
  year: 2022,
  isAdult: false,
  status: null,
});

function serve(creators: CreatorSearchHitDto[], works: string[]) {
  const asked = { works: 0, scopes: [] as string[] };
  server.use(
    http.get(apiUrl("/search/creators"), ({ request }) => {
      asked.scopes.push(new URL(request.url).searchParams.get("scope") ?? "");
      return HttpResponse.json({ items: creators });
    }),
    http.get(apiUrl("/search/works"), () => {
      asked.works++;
      return HttpResponse.json({ items: works.map(work), unavailable: [] });
    }),
    http.get(apiUrl("/games/search"), () => HttpResponse.json({ results: [] })),
    http.get(apiUrl("/*"), () => HttpResponse.json([])),
  );
  return asked;
}

describe("Search page creators", () => {
  beforeEach(() => {
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS", "GAMES"],
    } as unknown as typeof auth.user;
  });
  afterEach(() => {
    auth.user = null;
    localStorage.clear();
  });

  it("shows the creators that match well above the works", async () => {
    serve([VILLENEUVE, FROMSOFTWARE, GILLES], ["Villeneuve Pironi"]);
    visit("/app/search?query=villeneuve");
    renderWithQuery(SearchPage, {});

    const row = await screen.findByRole("region", {
      name: m.search_creators_title(),
    });
    const link = within(row).getByRole("link", { name: /Denis Villeneuve/ });
    expect(link.getAttribute("href")).toBe("/app/people/tmdb/137427");
    expect(
      within(row).getByRole("link", { name: /FromSoftware/ }),
    ).toBeTruthy();
    expect(within(row).queryByText("Gilles Villeneuve")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Villeneuve Pironi" }),
    ).toBeTruthy();
  });

  it("keeps a domain tab to its own catalogue's creators", async () => {
    serve([VILLENEUVE, FROMSOFTWARE, ZELDA], []);
    visit("/app/search?query=fromsoftware&type=GAMES");
    renderWithQuery(SearchPage, {});

    const row = await screen.findByRole("region", {
      name: m.search_creators_title(),
    });
    expect(
      within(row)
        .getByRole("link", { name: /FromSoftware/ })
        .getAttribute("href"),
    ).toBe("/app/studios/igdb/1012");
    expect(within(row).queryByText("Denis Villeneuve")).toBeNull();
    const franchise = within(row).getByRole("link", {
      name: /The Legend of Zelda/,
    });
    expect(
      [...franchise.querySelectorAll("img")].map((img) => img.src),
    ).toEqual([
      "https://img/oot.jpg",
      "https://img/totk.jpg",
      "https://img/botw.jpg",
    ]);
  });

  it("offers the creators that match less well when no work matches", async () => {
    serve([GILLES], []);
    visit("/app/search?query=gilles%20villeneuve");
    renderWithQuery(SearchPage, {});

    const row = await screen.findByRole("region", {
      name: m.search_creators_near(),
    });
    expect(within(row).getByText("Gilles Villeneuve")).toBeTruthy();
  });

  it("searches only people after an @, without works", async () => {
    const asked = serve([VILLENEUVE, GILLES], ["Villeneuve Pironi"]);
    visit("/app/search?query=%40villeneuve");
    renderWithQuery(SearchPage, {});

    const row = await screen.findByRole("region", {
      name: m.search_creators_people(),
    });
    expect(within(row).getByText("Gilles Villeneuve")).toBeTruthy();
    expect(asked.scopes).toContain("people");
    expect(asked.works).toBe(0);
  });

  it("keeps an opened creator among the recent searches", async () => {
    serve([VILLENEUVE], ["Villeneuve Pironi"]);
    visit("/app/search?query=villeneuve");
    renderWithQuery(SearchPage, {});
    const user = userEvent.setup();

    const link = await screen.findByRole("link", { name: /Denis Villeneuve/ });
    link.addEventListener("click", (e) => e.preventDefault());
    await user.click(link);

    expect(readRecentSearches()).toEqual([
      expect.objectContaining({
        href: "/app/people/tmdb/137427",
        name: "Denis Villeneuve",
      }),
    ]);
  });
});
