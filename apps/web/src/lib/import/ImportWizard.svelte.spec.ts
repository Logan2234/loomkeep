import type {
  CommitImportDto,
  ImportJobDto,
  ImportPlanDto,
} from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { Domain } from "@loomkeep/shared/enums";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importJobError } from "./import-presentation";
import ImportWizard from "./ImportWizard.svelte";

// Progress ticks arrive over the socket in the app; here every job is
// already settled on its first poll, so the socket only needs to exist.
vi.mock("#lib/realtime/socket.js", () => ({
  socket: { on: vi.fn(), off: vi.fn() },
  onRealtimeEvent: vi.fn(() => () => {}),
}));

const PLAN: ImportPlanDto = {
  groups: [
    {
      id: "READ",
      items: [
        {
          key: "dune",
          title: "Dune",
          sourceTitle: "Dune",
          context: { kind: "book", rating: null },
          coverUrl: null,
          match: {
            source: "OPEN_LIBRARY",
            sourceId: "OL1W",
            title: "Dune",
            year: 1965,
            coverUrl: null,
          },
          include: true,
          alreadyInLibrary: false,
          defaultStatus: "READ",
        },
        {
          key: "hyperion",
          title: "Hyperion (Cantos)",
          sourceTitle: "Hyperion (Cantos)",
          context: { kind: "book", rating: null },
          coverUrl: null,
          match: null,
          include: false,
          alreadyInLibrary: false,
          defaultStatus: "READ",
        },
      ],
    },
  ],
  counts: { total: 2, matched: 1, unresolved: 1, apiErrors: 0 },
  searchDomain: Domain.BOOKS,
};

const job = (id: string, extra: Partial<ImportJobDto>): ImportJobDto => ({
  id,
  status: "completed",
  progress: { done: 2, total: 2 },
  plan: null,
  report: null,
  ...extra,
});

const running = (id: string) =>
  job(id, { status: "running", progress: { done: 0, total: 2 } });

let commitBody: CommitImportDto | null;

/** The API side of a successful analyze → commit round trip. */
function serveImport(analysis: ImportJobDto = job("analysis", { plan: PLAN })) {
  server.use(
    http.post(apiUrl("/import/goodreads/analyze"), () =>
      HttpResponse.json(running(analysis.id)),
    ),
    http.get(apiUrl(`/import/${analysis.id}`), () =>
      HttpResponse.json(analysis),
    ),
    http.post(
      apiUrl(`/import/goodreads/${analysis.id}/commit`),
      async ({ request }) => {
        commitBody = (await request.json()) as CommitImportDto;
        return HttpResponse.json(running("commit"));
      },
    ),
    http.get(apiUrl("/import/commit"), () =>
      HttpResponse.json(
        job("commit", {
          report: {
            overwrite: false,
            tiles: [{ id: "READ", value: 1 }],
          },
        }),
      ),
    ),
  );
}

async function analyzeExport() {
  const user = userEvent.setup();
  const { client } = renderWithQuery(ImportWizard, { source: "goodreads" });

  const analyze = screen.getByRole<HTMLButtonElement>("button", {
    name: m.common_analyze(),
  });
  expect(analyze.disabled).toBe(true);

  await user.upload(
    document.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File(["Title,Author\nDune,Frank Herbert\n"], "goodreads.csv", {
      type: "text/csv",
    }),
  );
  await waitFor(() => expect(analyze.disabled).toBe(false));
  await user.click(analyze);

  return Object.assign(user, { client });
}

beforeEach(() => {
  commitBody = null;
});

describe("ImportWizard", () => {
  it("imports the reviewed selection and reports the outcome", async () => {
    serveImport();
    const user = await analyzeExport();

    expect(await screen.findByText("Dune")).toBeTruthy();
    // Only the automatically matched item starts selected; the other one
    // waits for a manual match.
    expect(
      screen.getByText(m.import_unmatched_count({ count: 1 })),
    ).toBeTruthy();

    // Read before the import: stale once it wrote to the library.
    const home = keys.home.myYear(2026);
    user.client.setQueryData(home, {});
    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    expect(await screen.findByText(m.import_completed_title())).toBeTruthy();
    expect(user.client.getQueryState(home)?.isInvalidated).toBe(true);
    expect(commitBody).toEqual({
      include: ["dune"],
      statuses: { dune: "READ" },
      overrides: {},
      overwrite: false,
    });
  });

  it("previews the lists the import will create", async () => {
    serveImport(
      job("analysis", {
        plan: { ...PLAN, lists: [{ name: "Kdrama night", itemCount: 4 }] },
      }),
    );
    await analyzeExport();

    expect(
      await screen.findByRole("heading", {
        name: `${m.import_lists_heading()} (1)`,
      }),
    ).toBeTruthy();
    expect(screen.getByText("Kdrama night")).toBeTruthy();
    expect(screen.getByText(m.import_list_titles({ count: "4" }))).toBeTruthy();
  });

  it("imports an item the user matched by hand", async () => {
    serveImport();
    server.use(
      http.get(apiUrl("/books/search"), ({ request }) => {
        expect(new URL(request.url).searchParams.get("q")).toBe(
          "Hyperion (Cantos)",
        );
        return HttpResponse.json({
          results: [
            {
              source: "OPEN_LIBRARY",
              sourceId: "OL2W",
              title: "Hyperion",
              year: 1989,
              coverUrl: null,
            },
          ],
        });
      }),
    );
    const user = await analyzeExport();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: m.import_match() }));
    await user.click(
      screen.getByRole("button", { name: m.common_search_action() }),
    );
    await user.click(await screen.findByRole("button", { name: /Hyperion/ }));

    await waitFor(() =>
      expect(
        screen.queryByText(m.import_unmatched_count({ count: 1 })),
      ).toBeNull(),
    );
    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    await screen.findByText(m.import_completed_title());
    expect(commitBody?.include).toEqual(["dune", "hyperion"]);
    expect(commitBody?.overrides).toEqual({
      hyperion: { source: "OPEN_LIBRARY", sourceId: "OL2W" },
    });
  });

  it("says when the catalogue didn't answer, and analyzes the same file again", async () => {
    const outage: ImportPlanDto = {
      ...PLAN,
      groups: [
        {
          ...PLAN.groups[0],
          items: PLAN.groups[0].items.map((item) =>
            item.match ? item : { ...item, apiError: true },
          ),
        },
      ],
      counts: { ...PLAN.counts, apiErrors: 1 },
    };
    serveImport(job("analysis", { plan: outage }));
    const user = await analyzeExport();

    expect(await screen.findByText(m.import_unanswered_one())).toBeTruthy();
    expect(screen.getByText(m.import_item_unanswered())).toBeTruthy();

    let input: unknown;
    server.use(
      http.post(apiUrl("/import/goodreads/analyze"), async ({ request }) => {
        input = ((await request.json()) as { input: unknown }).input;
        return HttpResponse.json(running("again"));
      }),
      http.get(apiUrl("/import/again"), () =>
        HttpResponse.json(job("again", { plan: PLAN })),
      ),
    );
    await user.click(
      screen.getByRole("button", { name: m.import_analyze_again() }),
    );

    expect(await screen.findByText("Dune")).toBeTruthy();
    expect(screen.queryByText(m.import_unanswered_one())).toBeNull();
    expect(input).toContain("Dune,Frank Herbert");
  });

  it("asks for confirmation before replacing the library", async () => {
    serveImport();
    const user = await analyzeExport();
    await screen.findByText("Dune");

    await user.click(
      screen.getByRole("checkbox", { name: m.import_overwrite_data() }),
    );
    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    expect(await screen.findByText(m.import_overwrite_title())).toBeTruthy();
    expect(commitBody).toBeNull();

    await user.click(
      screen.getByRole("button", { name: m.import_overwrite_confirm() }),
    );

    await screen.findByText(m.import_completed_title());
    expect(commitBody?.overwrite).toBe(true);
  });

  it("sends every file of a multi-file source, named, in one analysis", async () => {
    let input: string | null = null;
    server.use(
      http.post(apiUrl("/import/imdb/analyze"), async ({ request }) => {
        ({ input } = (await request.json()) as { input: string });
        return HttpResponse.json(running("analysis"));
      }),
      http.get(apiUrl("/import/imdb/analysis"), () =>
        HttpResponse.json(job("analysis", { plan: PLAN })),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(ImportWizard, { source: "imdb" });

    expect(screen.getByText(m.import_files_drop())).toBeTruthy();
    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      [
        new File(["Const\ntt1\n"], "ratings.csv", { type: "text/csv" }),
        new File(["Position,Const\n1,tt2\n"], "WATCHLIST.csv", {
          type: "text/csv",
        }),
      ],
    );
    expect(
      await screen.findByText(/ratings\.csv, WATCHLIST\.csv/),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.common_analyze() }));

    await waitFor(() => expect(input).not.toBeNull());
    expect(JSON.parse(input!)).toEqual([
      { name: "ratings.csv", text: "Const\ntt1\n" },
      { name: "WATCHLIST.csv", text: "Position,Const\n1,tt2\n" },
    ]);
  });

  it("returns to the upload step when the analysis fails", async () => {
    const failed = job("analysis", {
      status: "failed",
      errorCode: ErrorCode.ImportMalformedExport,
    });
    serveImport(failed);
    await analyzeExport();

    expect(await screen.findByText(importJobError(failed))).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.common_analyze() }),
    ).toBeTruthy();
  });

  it("searches each item of a mixed file in its own catalogue", async () => {
    const plan: ImportPlanDto = {
      groups: [
        {
          id: "albums",
          items: [
            {
              key: "a|0",
              title: "Kid A",
              sourceTitle: "Kid A",
              context: {
                kind: "row",
                year: 2000,
                status: "completed",
                rating: null,
              },
              coverUrl: null,
              match: null,
              include: false,
              alreadyInLibrary: false,
              defaultStatus: null,
              searchDomain: Domain.MUSIC,
            },
          ],
        },
      ],
      counts: { total: 1, matched: 0, unresolved: 1, apiErrors: 0 },
      // The plan's own catalogue is the films', not the album's.
      searchDomain: Domain.MEDIA,
    };
    serveImport(job("analysis", { plan }));
    server.use(
      http.get(apiUrl("/music/search"), () =>
        HttpResponse.json({
          results: [
            {
              source: "MUSICBRAINZ",
              sourceId: "mb1",
              title: "Kid A",
              artists: ["Radiohead"],
              year: 2000,
              coverUrl: null,
            },
          ],
        }),
      ),
    );
    const user = await analyzeExport();
    await screen.findByText("Kid A");

    await user.click(screen.getByRole("button", { name: m.import_match() }));
    await user.click(
      screen.getByRole("button", { name: m.common_search_action() }),
    );
    await user.click(await screen.findByRole("button", { name: /Kid A/ }));
    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    await screen.findByText(m.import_completed_title());
    expect(commitBody?.overrides).toEqual({
      "a|0": { source: "MUSICBRAINZ", sourceId: "mb1" },
    });
  });
});

describe("ImportWizard, a listening history", () => {
  const album = (key: string, listens: number) => ({
    key,
    title: key,
    sourceTitle: key,
    context: {
      kind: "album" as const,
      artist: "Radiohead",
      listens,
      tracksHeard: 5,
    },
    coverUrl: null,
    match: {
      source: "MUSICBRAINZ",
      sourceId: key,
      title: key,
      year: null,
      coverUrl: null,
    },
    include: listens > 0,
    alreadyInLibrary: false,
    defaultStatus: listens > 0 ? "LISTENED" : "TO_LISTEN",
  });

  const HISTORY: ImportPlanDto = {
    groups: [
      { id: "LISTENED", items: [album("OK Computer", 2)] },
      { id: "TO_LISTEN", items: [album("Kid A", 0)], unchecked: true },
    ],
    counts: { total: 2, matched: 2, unresolved: 0, apiErrors: 0 },
    searchDomain: Domain.MUSIC,
    historyLimit: 10_000,
  };

  let analyzedInput: string | null;

  beforeEach(() => {
    analyzedInput = null;
    server.use(
      http.post(apiUrl("/import/listenbrainz/analyze"), async ({ request }) => {
        analyzedInput = ((await request.json()) as { input: string }).input;
        return HttpResponse.json(running("history"));
      }),
      http.get(apiUrl("/import/history"), () =>
        HttpResponse.json(job("history", { plan: HISTORY })),
      ),
      http.post(
        apiUrl("/import/listenbrainz/history/commit"),
        async ({ request }) => {
          commitBody = (await request.json()) as CommitImportDto;
          return HttpResponse.json(running("commit"));
        },
      ),
      http.get(apiUrl("/import/commit"), () =>
        HttpResponse.json(
          job("commit", {
            report: {
              overwrite: false,
              tiles: [
                { id: "albums", value: 1 },
                { id: "listens", value: 2 },
              ],
            },
          }),
        ),
      ),
    );
  });

  it("leaves the albums only started unchecked, and offers the export past the API's reach", async () => {
    const user = userEvent.setup();
    renderWithQuery(ImportWizard, { source: "listenbrainz" });

    await user.type(
      screen.getByRole("textbox", { name: m.common_identifier() }),
      "logan",
    );
    await user.click(screen.getByRole("button", { name: m.common_analyze() }));

    expect(await screen.findByText("OK Computer")).toBeTruthy();
    expect(analyzedInput).toBe("logan");
    expect(
      screen.getByRole("button", { name: m.import_send_export() }),
    ).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "OK Computer" })
        .checked,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "Kid A" }).checked,
    ).toBe(false);
    // Only adds listens: nothing to overwrite.
    expect(screen.queryByText(m.import_overwrite_data())).toBeNull();

    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    await screen.findByText(m.import_completed_title());
    expect(commitBody?.include).toEqual(["OK Computer"]);
  });

  it("sends the export ZIP instead of a username", async () => {
    const user = userEvent.setup();
    renderWithQuery(ImportWizard, { source: "listenbrainz" });

    // "PK\x03\x04": what a ZIP starts with.
    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0])], "export.zip", {
        type: "application/zip",
      }),
    );
    expect(await screen.findByText("export.zip")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.common_analyze() }));

    await screen.findByText("OK Computer");
    expect(analyzedInput).toMatch(/^UEsD/);
  });
});

describe("podcast subscriptions (OPML)", () => {
  const RADIOLAB = {
    source: "PODCAST_INDEX",
    sourceId: "guid-1",
    title: "Radiolab",
    year: null,
    coverUrl: null,
  };
  const subscription = (
    key: string,
    title: string,
    match: typeof RADIOLAB | null,
  ) => ({
    key,
    title,
    sourceTitle: title,
    context: {
      kind: "podcast" as const,
      author: match && "WNYC Studios",
    },
    coverUrl: null,
    match,
    include: match !== null,
    alreadyInLibrary: false,
    defaultStatus: "LISTENING",
  });
  const PLAN: ImportPlanDto = {
    groups: [
      {
        id: "podcasts",
        items: [
          subscription("feed-0", "Radiolab", RADIOLAB),
          subscription("feed-1", "Twins", null),
        ],
      },
    ],
    counts: { total: 2, matched: 1, unresolved: 1, apiErrors: 0 },
    searchDomain: Domain.PODCASTS,
  };

  it("follows the shows found, and the one matched by hand", async () => {
    server.use(
      http.post(apiUrl("/import/opml/analyze"), () =>
        HttpResponse.json(running("subscriptions")),
      ),
      http.get(apiUrl("/import/subscriptions"), () =>
        HttpResponse.json(job("subscriptions", { plan: PLAN })),
      ),
      http.get(apiUrl("/podcasts/search"), () =>
        HttpResponse.json({
          results: [
            {
              source: "PODCAST_INDEX",
              sourceId: "guid-2",
              title: "Twins, the podcast",
              author: null,
              coverUrl: null,
            },
          ],
        }),
      ),
      http.post(
        apiUrl("/import/opml/subscriptions/commit"),
        async ({ request }) => {
          commitBody = (await request.json()) as CommitImportDto;
          return HttpResponse.json(running("commit"));
        },
      ),
      http.get(apiUrl("/import/commit"), () =>
        HttpResponse.json(
          job("commit", {
            report: {
              overwrite: false,
              tiles: [{ id: "podcasts", value: 2 }],
            },
          }),
        ),
      ),
    );
    const user = userEvent.setup({ applyAccept: false });
    const { container } = renderWithQuery(ImportWizard, { source: "opml" });

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["<opml/>"], "podcasts.opml"),
    );
    await user.click(screen.getByRole("button", { name: m.common_analyze() }));

    expect(await screen.findByText("WNYC Studios")).toBeTruthy();
    // It only adds shows: nothing to overwrite.
    expect(screen.queryByText(m.import_overwrite_data())).toBeNull();

    await user.click(screen.getByRole("button", { name: m.import_match() }));
    await user.click(
      screen.getByRole("button", { name: m.common_search_action() }),
    );
    await user.click(
      await screen.findByRole("button", { name: /Twins, the podcast/ }),
    );
    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );

    await screen.findByText(m.import_completed_title());
    expect(commitBody).toMatchObject({
      include: ["feed-0", "feed-1"],
      statuses: { "feed-0": "LISTENING", "feed-1": "LISTENING" },
      overrides: { "feed-1": { sourceId: "guid-2" } },
    });
  });
});

describe("ImportWizard in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  async function giveFile() {
    const user = userEvent.setup();
    renderWithQuery(ImportWizard, { source: "goodreads" });
    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["Title,Author\nDune,Frank Herbert\n"], "goodreads.csv", {
        type: "text/csv",
      }),
    );
    return user;
  }

  it("goes from the file to the library, one tab per group", async () => {
    serveImport();
    const user = await giveFile();

    // No button to press: the file was enough.
    expect(await screen.findByText("Dune")).toBeTruthy();
    expect(
      screen.getByText(m.import_tab_selected({ selected: "1", total: "2" })),
    ).toBeTruthy();

    // From the bar to the tab of what found no match.
    await user.click(
      screen.getByRole("button", {
        name: m.import_unmatched_count({ count: 1 }),
      }),
    );
    const todo = screen.getByRole("tab", {
      name: (name) => name.startsWith(m.import_tab_todo()),
    });
    expect(todo.getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(screen.queryByText("Dune")).toBe(null));
    expect(screen.getByText("Hyperion (Cantos)")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.common_import_action() }),
    );
    expect(await screen.findByText(m.library_added_title())).toBeTruthy();
    expect(commitBody?.include).toEqual(["dune"]);
  });

  it("offers to try again when the analysis fails", async () => {
    serveImport(job("analysis", { status: "failed" }));
    await giveFile();

    expect(await screen.findByText(m.import_processing_failed())).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: m.common_analyze(),
      }).disabled,
    ).toBe(false);
  });
});
