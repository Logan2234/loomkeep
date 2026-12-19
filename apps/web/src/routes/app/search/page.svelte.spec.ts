import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { Domain } from "@loomkeep/shared/enums";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchPage from "./+page.svelte";

const { scanNatively } = vi.hoisted(() => ({
  scanNatively: vi.fn(async () => null),
}));
vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
vi.mock("#lib/native/scan.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/native/scan.js")>()),
  isNativeScanAvailable: () => true,
  scanNatively,
}));

describe("Search page", () => {
  beforeEach(() => {
    scanNatively.mockClear();
    // The search panels' own queries aren't what these specs are about.
    server.use(http.get(apiUrl("/*"), () => HttpResponse.json([])));
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS", "GAMES"],
    } as unknown as typeof auth.user;
  });
  afterEach(() => {
    auth.user = null;
  });

  it("opens the scanner when the Android widget's button links here", async () => {
    visit("/app/search?type=BOOKS&scan=1");

    renderWithQuery(SearchPage, {});

    await waitFor(() => expect(scanNatively).toHaveBeenCalledTimes(1));
  });

  it("leads a scanned disc to its album, with its format (MUS-70)", async () => {
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS", "MUSIC"],
    } as unknown as typeof auth.user;
    scanNatively.mockResolvedValueOnce("724384960650" as never);
    server.use(
      http.get(apiUrl("/music/barcode/724384960650"), () =>
        HttpResponse.json({
          source: "MUSICBRAINZ",
          sourceId: "rg-discovery",
          format: "CD",
        }),
      ),
    );
    visit("/app/search?type=MUSIC&scan=1");

    renderWithQuery(SearchPage, {});

    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(
        "/app/music/rg-discovery?scanned=1&format=CD",
      ),
    );
  });

  it("starts no second disc scan while the scanner is open (MUS-70)", async () => {
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS", "MUSIC"],
    } as unknown as typeof auth.user;
    scanNatively.mockImplementationOnce(() => new Promise<never>(() => {}));
    visit("/app/search?type=MUSIC");
    renderWithQuery(SearchPage, {});
    const scan = await screen.findByRole("button", {
      name: m.scan_disc_title(),
    });

    await fireEvent.click(scan);
    await fireEvent.click(scan);

    expect(scanNatively).toHaveBeenCalledTimes(1);
    expect(scan.hasAttribute("disabled")).toBe(true);
  });

  it("follows the category of a new link while it's already open", async () => {
    visit("/app/search?type=GAMES");
    renderWithQuery(SearchPage, {});
    const active = (name: string) =>
      screen
        .getByRole("button", { name })
        .classList.contains("guichet-tab-active");
    await waitFor(() => expect(active(m.common_Games())).toBe(true));

    await goto("/app/search?type=BOOKS");

    await waitFor(() => expect(active(m.common_Books())).toBe(true));
  });

  it("adds a Members tab while social features are on, linked from the feed", async () => {
    appConfig.socialEnabled = true;
    server.use(
      http.get(apiUrl("/social/members/suggestions"), () =>
        HttpResponse.json({ friendsOfFriends: [], followers: [] }),
      ),
    );
    visit("/app/search?type=MEMBERS");

    renderWithQuery(SearchPage, {});

    const tab = await screen.findByRole("button", {
      name: new RegExp(m.members_title()),
    });
    expect(tab.classList.contains("guichet-tab-active")).toBe(true);
    expect(
      screen.getByRole("searchbox", { name: m.members_placeholder() }),
    ).toBeTruthy();
    appConfig.socialEnabled = false;
  });

  it("has no Members tab while social features are off", async () => {
    visit("/app/search");

    renderWithQuery(SearchPage, {});

    await screen.findByRole("button", { name: m.common_Games() });
    expect(
      screen.queryByRole("button", { name: m.members_title() }),
    ).toBeNull();
  });

  it("leaves the address alone once closed, a search still to mirror included", async () => {
    visit("/app/search?type=BOOKS");
    const { unmount } = renderWithQuery(SearchPage, {});

    unmount();
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(goto).not.toHaveBeenCalled();
  });

  it("doesn't scan on an ordinary visit", async () => {
    visit("/app/search?type=BOOKS");

    renderWithQuery(SearchPage, {});

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(scanNatively).not.toHaveBeenCalled();
  });
});

describe("Search page discovery shelves", () => {
  const item = (sourceId: string, title: string, provider: unknown = null) => ({
    source: "TMDB",
    sourceId,
    type: "MOVIE",
    title,
    year: 2026,
    coverUrl: null,
    isAdult: false,
    provider,
  });
  let discoverCalls = 0;

  function serve(hasServices: boolean) {
    discoverCalls = 0;
    server.use(
      http.get(apiUrl("/media/discover"), () => {
        discoverCalls++;
        return HttpResponse.json({
          region: "FR",
          hasServices,
          shelves: hasServices
            ? ["new", "popular", "cinema", "trending"]
            : ["cinema", "trending"],
        });
      }),
      http.get(apiUrl("/media/discover/:shelf"), ({ params }) =>
        HttpResponse.json({
          items: [
            params.shelf === "new"
              ? item("1", "Salt Road", {
                  id: 8,
                  name: "Netflix",
                  logoUrl: "https://image.tmdb.org/n.png",
                })
              : item(`${params.shelf}-1`, `Title ${params.shelf}`),
          ],
          hasMore: false,
        }),
      ),
      http.get(apiUrl("/media/tracked"), () => HttpResponse.json([])),
      http.get(apiUrl("/*"), () => HttpResponse.json([])),
    );
  }

  beforeEach(() => {
    auth.user = {
      id: "user-1",
      enabledDomains: ["MEDIA", "BOOKS"],
    } as unknown as typeof auth.user;
  });
  afterEach(() => {
    // Unmounted first: a page still mounted would react to the reset domains
    // with a discovery request of its own.
    cleanup();
    auth.user = null;
    appConfig.domains = Object.values(Domain);
    localStorage.clear();
  });

  it("fills the empty search with the four shelves, and leaves them once a search starts", async () => {
    serve(true);
    visit("/app/search");
    renderWithQuery(SearchPage, {});

    for (const title of [
      m.search_discover_new_title(),
      m.search_discover_popular_title(),
      m.search_discover_cinema_title(),
      m.search_discover_trending_title(),
    ]) {
      expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
    }

    expect(await screen.findByAltText("Netflix")).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: m.search_see_all() })[0]
        .getAttribute("href"),
    ).toBe("/app/media/discover/new");
    expect(screen.queryByText(m.search_discover_invite_title())).toBeNull();

    await fireEvent.input(screen.getByRole("searchbox"), {
      target: { value: "dune" },
    });

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: m.search_discover_new_title() }),
      ).toBeNull(),
    );
  });

  it("invites to pick services, and keeps the cinema and trending shelves, without any", async () => {
    serve(false);
    visit("/app/search");
    renderWithQuery(SearchPage, {});

    expect(
      await screen.findByRole("heading", {
        name: m.search_discover_invite_title(),
      }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("heading", {
        name: m.search_discover_trending_title(),
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: m.search_discover_new_title() }),
    ).toBeNull();
  });

  it("lets the services invite be closed for good, keeping the shelves", async () => {
    serve(false);
    visit("/app/search");
    const first = renderWithQuery(SearchPage, {});

    await fireEvent.click(
      await screen.findByRole("button", { name: m.common_close() }),
    );

    expect(
      screen.queryByRole("heading", { name: m.search_discover_invite_title() }),
    ).toBeNull();
    first.unmount();

    renderWithQuery(SearchPage, {});
    expect(
      await screen.findByRole("heading", {
        name: m.search_discover_trending_title(),
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: m.search_discover_invite_title() }),
    ).toBeNull();
  });

  it("shows nothing and asks nothing when the user turned video off", async () => {
    serve(true);
    auth.user = {
      id: "user-1",
      enabledDomains: ["BOOKS", "GAMES"],
    } as unknown as typeof auth.user;
    visit("/app/search");
    renderWithQuery(SearchPage, {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(discoverCalls).toBe(0);
    expect(
      screen.queryByRole("heading", {
        name: m.search_discover_trending_title(),
      }),
    ).toBeNull();
  });

  it("shows nothing and asks nothing when the instance doesn't offer video", async () => {
    serve(true);
    appConfig.domains = [Domain.BOOKS, Domain.GAMES];
    visit("/app/search");
    renderWithQuery(SearchPage, {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(discoverCalls).toBe(0);
  });

  it("keeps the shelves off the other domains' tabs", async () => {
    serve(true);
    visit("/app/search?type=BOOKS");
    renderWithQuery(SearchPage, {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(discoverCalls).toBe(0);
  });
});
