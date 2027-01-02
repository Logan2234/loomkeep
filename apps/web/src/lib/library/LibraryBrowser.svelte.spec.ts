import { upsertBookEntry } from "#lib/api/client.js";
import { ApiError } from "#lib/api/core.js";
import { resolveApiError } from "#lib/api/errors.js";
import type { PileSummaryDto } from "#lib/api/generated/contracts.js";
import {
  viewModeLabel,
  type LibraryBulkActions,
  type LibraryColumn,
  type LibraryItemView,
} from "#lib/library/library-view.js";
import { pileHeaderLabel } from "#lib/library/pile.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { type PagedResult } from "@loomkeep/shared/contracts";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  LibraryLoadParams,
  PileLoadParams,
} from "./library-filters.svelte";
import LibraryBrowser from "./LibraryBrowser.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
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

interface Entry {
  id: string;
  title: string;
  favorite?: boolean;
}

const card = createRawSnippet((entry: () => Entry) => ({
  render: () => `<p>${entry().title}</p>`,
}));

const itemView = (entry: Entry): LibraryItemView => ({
  href: `/app/books/${entry.id}`,
  title: entry.title,
  subtitle: null,
  imageUrl: null,
  status: { value: "READING", label: "Reading", cls: "" },
  ownership: "NONE",
  ownershipSource: null,
  reviewTarget: { type: "BOOK", id: "item" },
  rating: null,
  favorite: entry.favorite ?? false,
  progress: null,
  length: null,
  position: null,
  onHold: false,
  finishedAt: null,
  releaseYear: null,
});

const columns: LibraryColumn<Entry>[] = [
  { key: "title", kind: "title", label: "Titre", sort: "title" },
  {
    key: "notes",
    kind: "text",
    label: "Notes",
    defaultHidden: true,
    value: () => null,
  },
];

const pageOf = (
  items: Entry[],
  extra: Partial<PagedResult<Entry>> = {},
): PagedResult<Entry> => ({
  items,
  hasMore: false,
  total: items.length,
  ...extra,
});

const DUNE = { id: "1", title: "Dune" };
const HYPERION = { id: "2", title: "Hyperion" };

function renderBrowser(
  load: (params: LibraryLoadParams) => Promise<PagedResult<Entry>>,
  loadPile?: (params: PileLoadParams) => Promise<PileSummaryDto>,
  bulk?: LibraryBulkActions,
  setFavorite: (entry: Entry, next: boolean) => Promise<unknown> = vi.fn(
    async () => undefined,
  ),
  overrides: Record<string, unknown> = {},
) {
  return renderWithQuery(LibraryBrowser, {
    loadPile,
    bulk,
    setFavorite,
    icon: "book",
    title: "Books",
    subtitle: (count: number) => `${count} books`,
    noun: "livre",
    domain: "BOOKS",
    load,
    keyOf: (entry: Entry) => entry.id,
    statusOptions: [
      { label: "Reading", value: "READING" },
      { label: "Read", value: "READ" },
    ],
    sorts: [
      { label: "Added", value: "addedAt" },
      { label: "Title", value: "title" },
    ],
    defaultSort: "addedAt",
    card,
    itemView,
    columns,
    ...overrides,
  } as never);
}

const lastLoad = (load: ReturnType<typeof vi.fn>) =>
  load.mock.lastCall?.[0] as LibraryLoadParams;

async function openPanel(
  user: ReturnType<typeof userEvent.setup> = userEvent.setup(),
) {
  await user.click(
    screen.getByRole("button", {
      name: (name) =>
        name === m.common_filters() ||
        name === m.library_filters_active({ count: 1 }),
    }),
  );
  return screen.findByRole("complementary", {
    name: m.library_filters_title(),
  });
}

beforeEach(() => {
  localStorage.clear();
  layout.compact = false;
  visit("/app/books");
  server.use(
    http.get(apiUrl("/saved-views"), () => HttpResponse.json([])),
    http.get(apiUrl("/lists/editable"), () => HttpResponse.json([])),
  );
});

describe("LibraryBrowser", () => {
  function bulkActions(): LibraryBulkActions & {
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  } {
    return {
      statusOptions: [{ label: "Read", value: "READ" }],
      ownershipOptions: [{ label: "Physical", value: "PHYSICAL" }],
      ownershipSources: {},
      update: vi.fn(async () => ({ updated: 1, skipped: 0, next: null })),
      remove: vi.fn(async () => ({ updated: 1, skipped: 0, next: null })),
    };
  }

  async function startSelecting(user: ReturnType<typeof userEvent.setup>) {
    await user.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
  }

  it("shows a hidden column picked in the panel, remembered for this library", async () => {
    const user = userEvent.setup();
    localStorage.setItem("lk-library-view-books", "table");
    renderBrowser(
      vi.fn(async () => pageOf([DUNE])),
      undefined,
      bulkActions(),
    );
    await screen.findByRole("table");
    expect(screen.queryByRole("columnheader", { name: "Notes" })).toBeNull();

    const panel = await openPanel(user);
    await user.click(within(panel).getByRole("checkbox", { name: "Notes" }));

    expect(screen.getByRole("columnheader", { name: "Notes" })).toBeTruthy();
    expect(localStorage.getItem("lk-library-columns-books")).toBe(
      JSON.stringify(["title", "notes"]),
    );

    await user.click(
      within(panel).getByRole("button", { name: m.library_columns_reset() }),
    );
    expect(screen.queryByRole("columnheader", { name: "Notes" })).toBeNull();
    expect(localStorage.getItem("lk-library-columns-books")).toBeNull();
  });

  it("shows a favorite toggled from the table at once, and saves it", async () => {
    const user = userEvent.setup();
    const setFavorite = vi.fn(async () => undefined);
    localStorage.setItem("lk-library-view-books", "table");
    renderBrowser(
      vi.fn(async () => pageOf([{ ...DUNE, favorite: false }])),
      undefined,
      undefined,
      setFavorite,
    );
    await screen.findByRole("table");

    await user.click(
      screen.getByRole("button", { name: m.common_favorite_add() }),
    );

    expect(
      screen.getByRole("button", { name: m.common_favorite_remove() }),
    ).toBeTruthy();
    expect(setFavorite).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1" }),
      true,
    );
  });

  it("saves two rows favorited one right after the other", async () => {
    const user = userEvent.setup();
    const setFavorite = vi.fn(
      (_entry: Entry, _next: boolean) =>
        new Promise((resolve) => setTimeout(resolve, 50)),
    );
    localStorage.setItem("lk-library-view-books", "table");
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      undefined,
      setFavorite,
    );
    await screen.findByRole("table");

    const [first, second] = screen.getAllByRole("button", {
      name: m.common_favorite_add(),
    });
    await user.click(first!);
    await user.click(second!);

    expect(setFavorite.mock.calls.map(([entry]) => entry.id)).toEqual([
      "1",
      "2",
    ]);
  });

  it("puts a favorite back when saving it fails", async () => {
    const user = userEvent.setup();
    localStorage.setItem("lk-library-view-books", "table");
    renderBrowser(
      vi.fn(async () => pageOf([{ ...DUNE, favorite: false }])),
      undefined,
      undefined,
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await screen.findByRole("table");

    await user.click(
      screen.getByRole("button", { name: m.common_favorite_add() }),
    );

    expect(
      await screen.findByRole("button", { name: m.common_favorite_add() }),
    ).toBeTruthy();
  });

  it("applies a bulk action to exactly the picked entries", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(screen.getByRole("button", { name: "Hyperion" }));
    expect(
      screen.getByText(m.library_bulk_count_one({ count: 1 })),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: m.common_favorite() }));
    await user.click(
      screen.getByRole("menuitem", { name: m.common_favorite_add() }),
    );

    await waitFor(() =>
      expect(bulk.update).toHaveBeenCalledWith({ ids: ["2"], favorite: true }),
    );
  });

  it("targets the filters, not ids, once every matching entry is selected", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    visit("/app/books?status=READING");
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION], { hasMore: true, total: 42 })),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(
      screen.getByRole("button", { name: m.common_select_all() }),
    );
    await user.click(
      screen.getByRole("button", {
        name: m.library_select_all_matching({ count: 42 }),
      }),
    );
    expect(
      screen.getByText(m.library_bulk_count_many({ count: 42 })),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: m.common_status() }));
    await user.click(screen.getByRole("menuitem", { name: "Read" }));

    await waitFor(() =>
      expect(bulk.update).toHaveBeenCalledWith({
        filters: expect.objectContaining({ statuses: ["READING"] }),
        status: "READ",
      }),
    );
  });

  it("acts only on the works lent out when they are the ones shown", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    visit("/app/books?loan=LENT");
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION], { hasMore: true, total: 3 })),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(
      screen.getByRole("button", { name: m.common_select_all() }),
    );
    await user.click(
      screen.getByRole("button", {
        name: m.library_select_all_matching({ count: 3 }),
      }),
    );
    await user.click(screen.getByRole("button", { name: m.common_status() }));
    await user.click(screen.getByRole("menuitem", { name: "Read" }));

    await waitFor(() =>
      expect(bulk.update).toHaveBeenCalledWith({
        filters: expect.objectContaining({ loan: "LENT" }),
        status: "READ",
      }),
    );
  });

  it("runs a filter-wide action batch after batch, shows its progress, and stops when asked", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    let finishFirst!: () => void;
    bulk.update
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = () =>
              resolve({ updated: 100, skipped: 0, next: "e100" });
          }),
      )
      .mockResolvedValue({ updated: 100, skipped: 0, next: "e200" });
    visit("/app/books?status=READING");
    renderBrowser(
      vi.fn(async () =>
        pageOf([DUNE, HYPERION], { hasMore: true, total: 242 }),
      ),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(
      screen.getByRole("button", { name: m.common_select_all() }),
    );
    await user.click(
      screen.getByRole("button", {
        name: m.library_select_all_matching({ count: 242 }),
      }),
    );
    await user.click(screen.getByRole("button", { name: m.common_status() }));
    await user.click(screen.getByRole("menuitem", { name: "Read" }));

    expect(
      await screen.findByText(
        m.library_bulk_progress({ done: "0", total: "242" }),
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.library_bulk_stop() }),
    );
    finishFirst();

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: m.library_bulk_stopping() }),
      ).toBeNull(),
    );
    expect(bulk.update).toHaveBeenCalledOnce();
  });

  it("chains the batches the API asks for", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    bulk.update
      .mockResolvedValueOnce({ updated: 100, skipped: 0, next: "e100" })
      .mockResolvedValueOnce({ updated: 2, skipped: 0, next: null });
    visit("/app/books?status=READING");
    renderBrowser(
      vi.fn(async () =>
        pageOf([DUNE, HYPERION], { hasMore: true, total: 102 }),
      ),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(
      screen.getByRole("button", { name: m.common_select_all() }),
    );
    await user.click(
      screen.getByRole("button", {
        name: m.library_select_all_matching({ count: 102 }),
      }),
    );
    await user.click(screen.getByRole("button", { name: m.common_status() }));
    await user.click(screen.getByRole("menuitem", { name: "Read" }));

    await waitFor(() => expect(bulk.update).toHaveBeenCalledTimes(2));
    expect(bulk.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "READ", after: "e100" }),
    );
  });

  it("moves between entries with J/K and the arrows of the mode's axis", async () => {
    const user = userEvent.setup();
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      bulkActions(),
    );
    await screen.findByRole("link", { name: "Dune" });
    await startSelecting(user);
    const focusedTitle = () =>
      document.activeElement?.getAttribute("aria-label");

    await user.keyboard("j");
    expect(focusedTitle()).toBe("Dune");
    await user.keyboard("{ArrowRight}");
    expect(focusedTitle()).toBe("Hyperion");
    // Cards are a grid: up/down keep their native meaning.
    await user.keyboard("{ArrowUp}");
    expect(focusedTitle()).toBe("Hyperion");
    await user.keyboard("k");
    expect(focusedTitle()).toBe("Dune");

    await user.keyboard("x");
    expect(
      screen.getByRole("button", { name: "Dune" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("hides removed entries until the undo delay, and undoing keeps them", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(screen.getByRole("button", { name: "Dune" }));
    await user.click(screen.getByRole("button", { name: m.common_remove() }));

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Dune" })).toBeNull(),
    );
    expect(bulk.remove).not.toHaveBeenCalled();

    toast.items.at(-1)!.actions[0].onSelect();

    expect(await screen.findByRole("link", { name: "Dune" })).toBeTruthy();
    expect(bulk.remove).not.toHaveBeenCalled();
  });

  it("removes the entries once the toast leaves, even after leaving the page", async () => {
    const user = userEvent.setup();
    const bulk = bulkActions();
    const { unmount } = renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });

    await startSelecting(user);
    await user.click(screen.getByRole("button", { name: "Dune" }));
    await user.click(screen.getByRole("button", { name: m.common_remove() }));

    unmount();
    expect(bulk.remove).not.toHaveBeenCalled();
    toast.dismiss(toast.items.at(-1)!.id);

    await waitFor(() => expect(bulk.remove).toHaveBeenCalledOnce());
  });

  it("removes the entries before one of them is tracked again", async () => {
    const sent: string[] = [];
    server.use(
      http.put(apiUrl("/books"), () => {
        sent.push("add");
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    const bulk = bulkActions();
    bulk.remove.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      sent.push("remove");
      return { updated: 1, skipped: 0, next: null };
    });
    renderBrowser(
      vi.fn(async () => pageOf([DUNE, HYPERION])),
      undefined,
      bulk,
    );
    await screen.findByRole("link", { name: "Dune" });
    await startSelecting(user);
    await user.click(screen.getByRole("button", { name: "Dune" }));
    await user.click(screen.getByRole("button", { name: m.common_remove() }));

    await upsertBookEntry({
      source: "OPEN_LIBRARY",
      sourceId: "dune",
      status: "TO_READ",
    });

    expect(sent).toEqual(["remove", "add"]);
  });

  it("renders the mode picked, remembered for this library", async () => {
    const user = userEvent.setup();
    const load = vi.fn(async () => pageOf([DUNE, HYPERION]));
    renderBrowser(load);
    expect(await screen.findByRole("link", { name: "Dune" })).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: viewModeLabel("table", true) }),
    );

    expect(await screen.findByRole("table")).toBeTruthy();
    expect(localStorage.getItem("lk-library-view-books")).toBe("table");

    await user.click(screen.getByRole("button", { name: "Titre" }));
    await waitFor(() =>
      expect(lastLoad(load)).toMatchObject({ sort: "title" }),
    );
  });

  it("shows the first page and the library's total", async () => {
    const load = vi.fn(async () =>
      pageOf([DUNE, HYPERION], { hasMore: true, total: 42 }),
    );
    renderBrowser(load);

    expect(await screen.findByRole("link", { name: "Dune" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hyperion" })).toBeTruthy();
    expect(screen.getByText("42 books")).toBeTruthy();
    expect(lastLoad(load)).toMatchObject({
      query: "",
      statuses: [],
      favoritesOnly: false,
      sort: "addedAt",
      order: "desc",
      page: 1,
    });
  });

  it("keeps to what the user's streaming services include, kept in the address", async () => {
    visit("/app/media?services=mine");
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load, undefined, undefined, undefined, { domain: "MEDIA" });

    expect(await screen.findByText(m.library_my_services_chip())).toBeTruthy();
    expect(lastLoad(load)).toMatchObject({ onMyServices: true });
  });

  it("lists only the works to give back once the filter is on", async () => {
    const load = vi.fn(async () => pageOf([DUNE], { total: 1 }));
    visit("/app/books?loan=BORROWED");
    renderBrowser(load);

    await screen.findByText(m.library_loan_borrowed());
    expect(load).toHaveBeenLastCalledWith(
      expect.objectContaining({ loan: "BORROWED" }),
    );
  });

  it("brings the loan filter back with a saved view", async () => {
    const user = userEvent.setup();
    const load = vi.fn(async () => pageOf([DUNE]));
    server.use(
      http.get(apiUrl("/saved-views"), () =>
        HttpResponse.json([
          {
            id: "v1",
            name: "Lent out",
            domain: "BOOKS",
            filters: { loan: "LENT" },
            createdAt: "2026-09-01T00:00:00.000Z",
            updatedAt: "2026-09-01T00:00:00.000Z",
          },
        ]),
      ),
    );
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });

    await user.click(await screen.findByRole("button", { name: "Lent out" }));

    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        expect.objectContaining({ loan: "LENT" }),
      ),
    );
  });

  it("adds what's left in the pile to the header, summed over the list's filters", async () => {
    const pile: PileSummaryDto = {
      unit: "PAGES",
      amount: 4812,
      entries: 63,
      counted: 59,
      estimated: false,
    };
    const loadPile = vi.fn(async () => pile);
    visit("/app/books?status=READING&fav=1&sort=title");
    renderBrowser(
      vi.fn(async () => pageOf([DUNE], { total: 63 })),
      loadPile,
    );

    expect(
      await screen.findByText(`63 books · ${pileHeaderLabel("BOOKS", pile)}`),
    ).toBeTruthy();
    // The filters, never the order or the page: a pile has neither.
    expect(loadPile).toHaveBeenLastCalledWith({
      query: "",
      statuses: ["READING"],
      favoritesOnly: true,
      loan: null,
      ownership: [],
      onMyServices: false,
      // BOOKS' extra filter: "free to read online", off here.
      extra: false,
    });
  });

  it("leaves the header alone when nothing in the pile can be counted", async () => {
    renderBrowser(
      vi.fn(async () => pageOf([DUNE], { total: 1 })),
      vi.fn(async () => ({
        unit: "PAGES" as const,
        amount: 0,
        entries: 3,
        counted: 0,
        estimated: false,
      })),
    );

    expect(await screen.findByText("1 books")).toBeTruthy();
  });

  it("loads the next page once the end of the grid is reached", async () => {
    const load = vi.fn(async ({ page }: LibraryLoadParams) =>
      page === 1
        ? pageOf([DUNE], { hasMore: true, total: 2 })
        : pageOf([HYPERION], { total: 2 }),
    );
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });

    intersect?.();

    expect(await screen.findByRole("link", { name: "Hyperion" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Dune" })).toBeTruthy();
    expect(lastLoad(load).page).toBe(2);
  });

  it("restores the filters a previous visit left in the address", async () => {
    visit("/app/books?q=dune&status=READ&fav=1&sort=title&order=asc");
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);

    await screen.findByRole("link", { name: "Dune" });
    expect(lastLoad(load)).toMatchObject({
      query: "dune",
      statuses: ["READ"],
      favoritesOnly: true,
      sort: "title",
      order: "asc",
    });
  });

  it("filters games by the platforms picked, kept in the address", async () => {
    visit("/app/games?platform=Nintendo+Switch");
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load, undefined, undefined, undefined, {
      domain: "GAMES",
      platformOptions: [
        { label: "Nintendo Switch", value: "Nintendo Switch" },
        { label: "PlayStation 5", value: "PlayStation 5" },
      ],
    });

    await screen.findByRole("link", { name: "Dune" });
    expect(lastLoad(load).extra).toEqual(["Nintendo Switch"]);

    const panel = await openPanel();
    await userEvent.click(
      within(panel).getByRole("button", { name: "PlayStation 5" }),
    );

    await waitFor(() =>
      expect(lastLoad(load).extra).toEqual([
        "Nintendo Switch",
        "PlayStation 5",
      ]),
    );
  });

  it("filters albums by the release types picked, kept in the address", async () => {
    visit("/app/music?release=EP");
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load, undefined, undefined, undefined, { domain: "MUSIC" });

    await screen.findByRole("link", { name: "Dune" });
    expect(lastLoad(load).extra).toEqual(["EP"]);

    const panel = await openPanel();
    await userEvent.click(
      within(panel).getByRole("button", { name: m.music_album_type_single() }),
    );

    await waitFor(() => expect(lastLoad(load).extra).toEqual(["EP", "Single"]));
  });

  it("refetches and keeps the address in sync when a filter changes", async () => {
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });

    const panel = await openPanel();
    await userEvent.click(
      within(panel).getByRole("button", { name: m.common_favorites() }),
    );
    await userEvent.click(
      within(panel).getByRole("button", {
        name: `↑ ${m.library_sort_asc()}`,
      }),
    );

    await waitFor(() =>
      expect(lastLoad(load)).toMatchObject({
        favoritesOnly: true,
        order: "asc",
        page: 1,
      }),
    );
    expect(goto).toHaveBeenLastCalledWith(
      "?fav=1&order=asc",
      expect.objectContaining({ replace: true }),
    );
  });

  // Regression for #182: syncing the address used to re-trigger itself,
  // navigating forever as soon as the page mounted.
  it("syncs the address once per change, not in a loop", async () => {
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });

    const panel = await openPanel();
    await userEvent.click(
      within(panel).getByRole("button", { name: m.common_favorites() }),
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(goto.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("filters by the status pills on the toolbar", async () => {
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });
    const statuses = screen.getByRole("group", { name: m.common_status() });

    await userEvent.click(
      within(statuses).getByRole("button", { name: "Read" }),
    );
    await userEvent.click(
      within(statuses).getByRole("button", { name: "Reading" }),
    );

    await waitFor(() =>
      expect(lastLoad(load).statuses).toEqual(["READ", "READING"]),
    );
    expect(
      within(statuses)
        .getByRole("button", { name: "Read" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("keeps the panel's filters on the toolbar, each removable from there", async () => {
    visit("/app/books?fav=1");
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });
    expect(
      screen.getByRole("button", {
        name: m.library_filters_active({ count: 1 }),
      }),
    ).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", {
        name: m.library_remove_filter({ label: m.common_favorites() }),
      }),
    );

    await waitFor(() => expect(lastLoad(load).favoritesOnly).toBe(false));
    expect(
      screen.queryByRole("button", {
        name: m.library_filters_active({ count: 1 }),
      }),
    ).toBeNull();
  });

  it("remembers the poster size picked in the panel, for this library", async () => {
    renderBrowser(vi.fn(async () => pageOf([DUNE])));
    await screen.findByRole("link", { name: "Dune" });

    const panel = await openPanel();
    await userEvent.click(
      within(panel).getByRole("button", { name: m.library_size_small() }),
    );

    expect(localStorage.getItem("lk-library-poster-size-books")).toBe("small");
  });

  it("toggles the search with a magnifier on a phone, dropping its query when hidden", async () => {
    layout.compact = true;
    const user = userEvent.setup();
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });
    const magnifier = screen.getByRole("button", {
      name: m.library_filter_placeholder(),
    });
    expect(
      screen.queryByRole("searchbox", { name: m.library_filter_placeholder() }),
    ).toBeNull();

    await user.click(magnifier);
    await user.type(
      await screen.findByRole("searchbox", {
        name: m.library_filter_placeholder(),
      }),
      "dune",
    );
    expect(magnifier.getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(lastLoad(load).query).toBe("dune"));

    await user.click(magnifier);

    expect(magnifier.getAttribute("aria-pressed")).toBe("false");
    await waitFor(() => expect(lastLoad(load).query).toBe(""));
  });

  it("searches only once typing settles", async () => {
    const load = vi.fn(async () => pageOf([DUNE]));
    renderBrowser(load);
    await screen.findByRole("link", { name: "Dune" });
    const callsBeforeTyping = load.mock.calls.length;

    await userEvent.type(
      screen.getByRole("searchbox", { name: m.library_filter_placeholder() }),
      "dune",
    );

    await waitFor(() => expect(lastLoad(load).query).toBe("dune"));
    // One fetch for the settled query, not one per keystroke.
    expect(load.mock.calls.length).toBe(callsBeforeTyping + 1);
  });

  it("invites to search the catalogue when the library is empty", async () => {
    renderBrowser(vi.fn(async () => pageOf([])));

    expect(
      await screen.findByText(m.library_empty_domain({ noun: "livre" })),
    ).toBeTruthy();
    const link = screen.getByRole("link", {
      name: m.library_search_noun({ noun: "livre" }),
    });
    expect(link.getAttribute("href")).toBe("/app/search?type=BOOKS");
    // Someone arriving from another tracker shouldn't have to re-enter it.
    expect(
      screen
        .getByRole("link", { name: m.library_empty_import() })
        .getAttribute("href"),
    ).toBe("/app/settings/import");
  });

  it("offers to clear filters that match nothing", async () => {
    visit("/app/books?fav=1");
    const load = vi.fn(async ({ favoritesOnly }: LibraryLoadParams) =>
      favoritesOnly ? pageOf([]) : pageOf([DUNE]),
    );
    renderBrowser(load);

    expect(
      await screen.findByText(m.library_empty_filters({ noun: "livre" })),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: m.common_clear_filters() }),
    );

    expect(await screen.findByRole("link", { name: "Dune" })).toBeTruthy();
    expect(lastLoad(load).favoritesOnly).toBe(false);
  });

  describe("on a page that leaves some statuses out until picked", () => {
    const aheadOnly = { unpickedStatuses: ["READING"] };

    it("shows what's ahead with no pill picked, keeping a bare address", async () => {
      const load = vi.fn(async () => pageOf([DUNE]));
      renderBrowser(load, undefined, undefined, undefined, aheadOnly);

      await screen.findByRole("link", { name: "Dune" });
      expect(lastLoad(load).statuses).toEqual(["READING"]);
      const statuses = screen.getByRole("group", { name: m.common_status() });
      for (const pill of within(statuses).getAllByRole("button"))
        expect(pill.getAttribute("aria-pressed")).toBe("false");
      expect(goto).not.toHaveBeenCalledWith(
        expect.stringContaining("status"),
        expect.anything(),
      );
    });

    it("lists the pills of what shows unpicked first, the others after", async () => {
      renderBrowser(
        vi.fn(async () => pageOf([DUNE])),
        undefined,
        undefined,
        undefined,
        {
          ...aheadOnly,
          statusOptions: [
            { label: "Read", value: "READ" },
            { label: "Reading", value: "READING" },
          ],
        },
      );
      await screen.findByRole("link", { name: "Dune" });

      const statuses = screen.getByRole("group", { name: m.common_status() });
      expect(
        within(statuses)
          .getAllByRole("button")
          .map((pill) => pill.textContent?.trim()),
      ).toEqual(["Reading", "Read"]);
    });

    it("shows a left-out status once its pill is picked", async () => {
      const load = vi.fn(async () => pageOf([DUNE]));
      renderBrowser(load, undefined, undefined, undefined, aheadOnly);
      await screen.findByRole("link", { name: "Dune" });

      const statuses = screen.getByRole("group", { name: m.common_status() });
      await userEvent.click(
        within(statuses).getByRole("button", { name: "Read" }),
      );

      await waitFor(() => expect(lastLoad(load).statuses).toEqual(["READ"]));
    });

    it("still invites to search the catalogue when the library is empty", async () => {
      server.use(
        http.get(apiUrl("/library/domain-counts"), () =>
          HttpResponse.json({ BOOKS: 0 }),
        ),
      );
      renderBrowser(
        vi.fn(async () => pageOf([])),
        undefined,
        undefined,
        undefined,
        aheadOnly,
      );

      expect(
        await screen.findByText(m.library_empty_domain({ noun: "livre" })),
      ).toBeTruthy();
    });

    it("points to the status pills when everything in it is done", async () => {
      server.use(
        http.get(apiUrl("/library/domain-counts"), () =>
          HttpResponse.json({ BOOKS: 3 }),
        ),
      );
      renderBrowser(
        vi.fn(async () => pageOf([])),
        undefined,
        undefined,
        undefined,
        aheadOnly,
      );

      expect(await screen.findByText(m.library_empty_unpicked())).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: m.common_clear_filters() }),
      ).toBeNull();
    });
  });

  it("shows a translated error when the library can't be loaded", async () => {
    const failure = new ApiError(0, "offline", ErrorCode.NetworkOffline);
    renderBrowser(vi.fn(async () => Promise.reject(failure)));

    expect(await screen.findByText(resolveApiError(failure))).toBeTruthy();
  });

  describe("on the page itself", () => {
    it("counts each status under the other filters, whatever pill is picked", async () => {
      const user = userEvent.setup();
      visit("/app/books?fav=1");
      const loadStatusCounts = vi.fn(async (_params: PileLoadParams) => [
        { status: "READING", count: 5 },
      ]);
      renderBrowser(
        vi.fn(async () => pageOf([DUNE])),
        undefined,
        undefined,
        undefined,
        { loadStatusCounts },
      );

      const reading = await screen.findByRole("button", { name: "Reading 5" });
      // Nothing in it: the API leaves it out.
      expect(screen.getByRole("button", { name: "Read 0" })).toBeTruthy();
      expect(loadStatusCounts.mock.lastCall?.[0].favoritesOnly).toBe(true);

      await user.click(reading);
      await waitFor(() =>
        expect(reading.getAttribute("aria-pressed")).toBe("true"),
      );
      expect(loadStatusCounts).toHaveBeenCalledTimes(1);
    });

    it("opens the filters beside the works, and leaves them open", async () => {
      const user = userEvent.setup();
      const load = vi.fn(async () => pageOf([DUNE]));
      renderBrowser(load);
      await screen.findByRole("link", { name: "Dune" });

      const button = screen.getByRole("button", { name: m.common_filters() });
      await user.click(button);
      const panel = screen.getByRole("complementary", {
        name: m.library_filters_title(),
      });
      await user.click(
        within(panel).getByRole("button", { name: m.common_favorites() }),
      );

      await waitFor(() => expect(lastLoad(load).favoritesOnly).toBe(true));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(panel.isConnected).toBe(true);

      await user.click(
        screen.getByRole("button", {
          name: m.library_filters_active({ count: 1 }),
        }),
      );
      await waitFor(() => expect(panel.isConnected).toBe(false));
    });

    const catalogPreview = createRawSnippet(
      (_query: () => string, onResults: () => (n: number) => void) => ({
        render: () => `<button>Report</button>`,
        setup: (button) => {
          button.addEventListener("click", () => onResults()(3));
        },
      }),
    );

    it("sets its toolbar aside for the catalogue's suggestions, until the search changes", async () => {
      const user = userEvent.setup();
      visit("/app/books?q=dune");
      let found: Entry[] = [];
      const load = vi.fn(async () => pageOf(found));
      const { client } = renderBrowser(load, undefined, undefined, undefined, {
        catalogPreview,
      });

      await user.click(await screen.findByRole("button", { name: "Report" }));
      expect(screen.getByText(m.library_catalog_title())).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Reading" })).toBeNull();
      expect(
        screen.queryByRole("button", { name: m.common_filters() }),
      ).toBeNull();

      // One of them added: it now matches, and the others stay.
      found = [DUNE];
      await client.invalidateQueries();
      await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
      expect(screen.getByText(m.library_catalog_title())).toBeTruthy();

      await user.click(screen.getByRole("button", { name: m.common_clear() }));
      expect(await screen.findByRole("link", { name: "Dune" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Reading" })).toBeTruthy();
    });

    it("offers to search every domain when the catalogue has nothing either", async () => {
      const user = userEvent.setup();
      visit("/app/books?q=zzqx");
      renderBrowser(
        vi.fn(async () => pageOf([])),
        undefined,
        undefined,
        undefined,
        {
          catalogPreview: createRawSnippet(
            (_query: () => string, onResults: () => (n: number) => void) => ({
              render: () => `<button>Report</button>`,
              setup: (button) => {
                button.addEventListener("click", () => onResults()(0));
              },
            }),
          ),
        },
      );

      await user.click(await screen.findByRole("button", { name: "Report" }));
      expect(
        screen
          .getByRole("link", { name: m.library_nowhere_search() })
          .getAttribute("href"),
      ).toBe("/app/search?query=zzqx");
    });

    it("keeps to a way of holding the works, the unset one named", async () => {
      const user = userEvent.setup();
      const load = vi.fn(async () => pageOf([DUNE]));
      renderBrowser(load, undefined, {
        ...bulkActions(),
        ownershipOptions: [
          { label: "None", value: "NONE" },
          { label: "Physical", value: "PHYSICAL" },
        ],
      });
      await screen.findByRole("link", { name: "Dune" });

      await user.click(
        screen.getByRole("button", { name: m.common_filters() }),
      );
      const panel = screen.getByRole("complementary", {
        name: m.library_filters_title(),
      });
      await user.click(
        within(panel).getByRole("button", {
          name: m.library_ownership_unset(),
        }),
      );

      await waitFor(() => expect(lastLoad(load).ownership).toEqual(["NONE"]));
    });

    it("sizes the posters of the wall too", async () => {
      const user = userEvent.setup();
      renderBrowser(vi.fn(async () => pageOf([DUNE])));
      await screen.findByRole("link", { name: "Dune" });

      await user.click(
        screen.getByRole("button", { name: m.common_filters() }),
      );
      const sizes = () =>
        screen.queryByRole("group", { name: m.library_poster_size() });

      for (const [mode, sized] of [
        ["cards", true],
        ["wall", true],
        ["table", false],
      ] as const) {
        await user.click(
          screen.getByRole("button", { name: viewModeLabel(mode, true) }),
        );
        await waitFor(() => expect(sizes() !== null).toBe(sized));
      }
    });

    it("sorts from the page, by release year too", async () => {
      const user = userEvent.setup();
      const load = vi.fn(async () => pageOf([DUNE]));
      renderBrowser(load);

      const sorted = () =>
        screen.getByRole("button", { name: /^(Trié|Sorted)/ });
      await user.click(sorted());
      await user.click(
        await screen.findByRole("menuitemradio", { name: m.common_year() }),
      );
      await waitFor(() => expect(lastLoad(load).sort).toBe("released"));

      await user.click(sorted());
      await user.click(
        await screen.findByRole("menuitemradio", {
          name: m.library_sort_asc(),
        }),
      );
      await waitFor(() => expect(lastLoad(load).order).toBe("asc"));
    });

    it("selects from its bar: the loaded works, then all the filters match", async () => {
      const user = userEvent.setup();
      const bulk = bulkActions();
      renderBrowser(
        vi.fn(async () => pageOf([DUNE, HYPERION], { total: 40 })),
        undefined,
        bulk,
      );
      await screen.findByRole("link", { name: "Dune" });

      await user.click(
        screen.getByRole("button", { name: m.library_select_start() }),
      );
      const bar = await screen.findByRole("toolbar", {
        name: m.library_bulk_toolbar(),
      });
      const remove = within(bar).getByRole<HTMLButtonElement>("button", {
        name: m.common_remove(),
      });
      expect(remove.disabled).toBe(true);

      await user.click(screen.getByRole("button", { name: "Dune" }));
      expect(remove.disabled).toBe(false);

      await user.click(
        within(bar).getByRole("button", { name: m.common_select_all() }),
      );
      await user.click(
        within(bar).getByRole("button", {
          name: m.library_select_all_matching({ count: "40" }),
        }),
      );
      expect(
        within(bar).getByRole("button", { name: m.library_clear_selection() }),
      ).toBeTruthy();
    });
  });
});
