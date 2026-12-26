import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { readRecentSearches } from "#lib/search/recent-searches.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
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

describe("SearchPage, V2", () => {
  beforeEach(() => {
    applyUiVersion(true);
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS", "GAMES"],
    } as unknown as typeof auth.user;
  });
  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
    localStorage.clear();
  });

  it("answers a person's name with that person, the others beside", async () => {
    serve([VILLENEUVE, FROMSOFTWARE], ["Villeneuve Pironi"]);
    visit("/app/search?query=denis%20villeneuve");
    renderWithQuery(SearchPage, {});

    const best = await screen.findByRole("heading", {
      name: "Denis Villeneuve",
    });
    expect(within(best).getByRole("link").getAttribute("href")).toBe(
      "/app/people/tmdb/137427",
    );
    expect(screen.getByRole("link", { name: /FromSoftware/ })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Villeneuve Pironi" }),
    ).toBeTruthy();
  });

  it("puts the work titled as typed first, once, with a button to add it", async () => {
    serve([], ["Dune", "Dune Messiah"]);
    const added = vi.fn();
    server.use(
      http.put(apiUrl("/media"), async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({ mediaItem: { id: "m" } });
      }),
    );
    visit("/app/search?query=dune");
    renderWithQuery(SearchPage, {});

    await screen.findByRole("heading", { name: "Dune" });
    expect(screen.getAllByRole("link", { name: "Dune" })).toHaveLength(1);
    await userEvent.click(
      screen.getByRole("button", { name: m.library_add() }),
    );
    await waitFor(() => expect(added).toHaveBeenCalledOnce());
  });

  it("clears the field, and switches domain with its button", async () => {
    serve([], ["Dune"]);
    visit("/app/search?query=dune");
    renderWithQuery(SearchPage, {});

    const field = () => screen.getByRole<HTMLInputElement>("searchbox");
    await userEvent.click(
      screen.getByRole("button", { name: m.common_clear() }),
    );
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());

    const books = screen.getByRole("button", { name: m.common_Books() });
    await userEvent.click(books);
    expect(books.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: m.book_isbn() })).toBeTruthy();
  });

  it("selects several results from the button beside the filter", async () => {
    serve([], []);
    server.use(
      http.get(apiUrl("/games/search"), () =>
        HttpResponse.json({
          results: ["Hades", "Hades II"].map((title) => ({
            source: "IGDB",
            sourceId: title,
            title,
            year: 2020,
            coverUrl: null,
            isAdult: false,
            kind: null,
            via: [],
          })),
        }),
      ),
      http.get(apiUrl("/games"), () =>
        HttpResponse.json({ items: [], total: 0, hasMore: false }),
      ),
    );
    visit("/app/search?query=hades&type=GAMES");
    renderWithQuery(SearchPage, {});

    await userEvent.click(
      await screen.findByRole("button", { name: m.library_select_start() }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Hades II" }));
    expect(
      screen.getByRole("toolbar", { name: m.search_selection_toolbar() }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Hades II" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("keeps the best match level with three people, the others unfolding", async () => {
    serve(
      ["A", "B", "C", "D", "E"].map((name) =>
        creator({ id: name, name: `Dune ${name}` }),
      ),
      ["Dune"],
    );
    visit("/app/search?query=dune");
    renderWithQuery(SearchPage, {});

    await screen.findByRole("link", { name: /Dune C/ });
    expect(screen.queryByRole("link", { name: /Dune D/ })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: m.work_see_more_count({ count: 2 }) }),
    );
    expect(screen.getByRole("link", { name: /Dune E/ })).toBeTruthy();
  });

  it("keeps an opened creator among the recent searches, without the letters typed", async () => {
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
