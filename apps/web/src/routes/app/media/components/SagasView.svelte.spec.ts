import type { SagaMemberDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import type {
  LibrarySagaDto,
  LibrarySagasDto,
} from "@loomkeep/shared/contracts";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createRawSnippet, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SagasView from "./SagasView.svelte";

const work = (
  sourceId: string,
  title: string,
  extra: Partial<SagaMemberDto> = {},
): SagaMemberDto => ({
  source: "TMDB",
  sourceId,
  type: "MOVIE",
  title,
  year: 2021,
  coverUrl: null,
  isAdult: false,
  releaseDate: "2021-09-15",
  upcoming: false,
  status: null,
  ...extra,
});

const saga = (
  title: string,
  members: SagaMemberDto[],
  next: SagaMemberDto | null,
): LibrarySagaDto<SagaMemberDto> => ({
  key: `TMDB:${title}`,
  title,
  members,
  next,
  seen: members.filter((x) => x.status === "COMPLETED").length,
  released: members.filter((x) => !x.upcoming).length,
  lastActivityAt: "2026-10-01T00:00:00.000Z",
  finishedAt: next ? null : "2026-09-20T00:00:00.000Z",
});

const dune2 = work("693134", "Dune : Deuxième partie");
const spiderVerse3 = work("911916", "Beyond the Spider-Verse", {
  upcoming: true,
  releaseDate: null,
});
const SAGAS: LibrarySagasDto<SagaMemberDto> = {
  inProgress: [
    saga(
      "Dune",
      [work("438631", "Dune", { status: "COMPLETED" }), dune2],
      dune2,
    ),
  ],
  waiting: [
    saga(
      "Spider-Verse",
      [
        work("324857", "Into the Spider-Verse", { status: "COMPLETED" }),
        spiderVerse3,
      ],
      spiderVerse3,
    ),
  ],
  finished: [
    saga(
      "Le Seigneur des anneaux",
      [
        work("120", "La Communauté de l'anneau", { status: "COMPLETED" }),
        work("121", "Les Deux Tours", { status: "DROPPED" }),
      ],
      null,
    ),
  ],
};

const modeSwitch = createRawSnippet(() => ({ render: () => "<span></span>" }));

function serve(sagas: LibrarySagasDto<SagaMemberDto> = SAGAS) {
  const requests: URL[] = [];
  server.use(
    http.get(apiUrl("/media/sagas"), ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json(sagas);
    }),
  );
  return requests;
}

beforeEach(() => {
  layout.compact = false;
});

describe("SagasView", () => {
  it("splits the sagas in progress from the ones waiting on a sequel", async () => {
    serve();

    renderWithQuery(SagasView, { modeSwitch });

    const inProgress = await screen.findByRole("list", {
      name: m.media_sagas_in_progress(),
    });
    expect(within(inProgress).getByText("Dune")).toBeTruthy();
    expect(
      within(inProgress).getByText(
        m.media_sagas_next({ title: "Dune : Deuxième partie" }),
        { exact: false },
      ),
    ).toBeTruthy();

    const waiting = screen.getByRole("list", { name: m.media_sagas_waiting() });
    expect(within(waiting).getByText("Spider-Verse")).toBeTruthy();
    expect(within(waiting).getByText(m.media_saga_upcoming())).toBeTruthy();
  });

  it("keeps the finished sagas folded until asked for", async () => {
    serve();
    const user = userEvent.setup();

    renderWithQuery(SagasView, { modeSwitch });
    await screen.findByText("Dune");
    expect(screen.queryByText("Le Seigneur des anneaux")).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: m.media_sagas_show_finished({ count: 1 }),
      }),
    );

    const finished = await screen.findByRole("list", {
      name: m.media_sagas_finished(),
    });
    expect(within(finished).getByText("Le Seigneur des anneaux")).toBeTruthy();
    expect(
      within(finished).queryByRole("button", { name: /À voir|To watch/ }),
    ).toBeNull();
  });

  it("offers no fold when no saga is finished", async () => {
    serve({ ...SAGAS, finished: [] });

    renderWithQuery(SagasView, { modeSwitch });
    await screen.findByText("Dune");

    expect(
      screen.queryByRole("button", {
        name: m.media_sagas_show_finished({ count: 0 }),
      }),
    ).toBeNull();
    // The filters panel's button aside, nothing folds.
    expect(
      screen
        .queryAllByRole("button", { expanded: false })
        .filter((button) => button.getAttribute("aria-haspopup") !== "dialog"),
    ).toEqual([]);
  });

  it("adds the next work of a saga to the watchlist", async () => {
    serve();
    let body: unknown = null;
    server.use(
      http.put(apiUrl("/media"), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: "entry-1" });
      }),
    );
    const user = userEvent.setup();

    renderWithQuery(SagasView, { modeSwitch });

    await user.click(
      await screen.findByRole("button", {
        name: m.media_saga_add_label({ title: "Dune : Deuxième partie" }),
      }),
    );

    await waitFor(() =>
      expect(body).toEqual({
        source: "TMDB",
        sourceId: "693134",
        type: "MOVIE",
        status: "PLANNED",
      }),
    );
  });

  it("offers only the filters a saga can answer, in the filters panel", async () => {
    const requests = serve();
    const user = userEvent.setup();

    renderWithQuery(SagasView, { modeSwitch });
    await screen.findByText("Dune");

    expect(screen.queryByRole("group", { name: m.common_status() })).toBeNull();
    await user.click(
      screen.getByRole("button", { name: new RegExp(m.common_filters()) }),
    );
    const panel = await screen.findByRole("dialog", {
      name: m.library_filters_title(),
    });
    expect(
      within(panel).queryByRole("switch", {
        name: m.library_favorites_only(),
      }),
    ).toBeNull();

    // Only films have sagas now: there is no type to pick.
    expect(
      within(panel).queryByRole("group", { name: m.common_type() }),
    ).toBeNull();
    expect(requests.at(-1)?.searchParams.getAll("type")).toEqual([]);
  });

  it("searches from the header, beside the view switch", async () => {
    const requests = serve();
    const user = userEvent.setup();

    renderWithQuery(SagasView, { modeSwitch });
    await screen.findByText("Dune");

    await user.type(
      screen.getByRole("searchbox", { name: m.library_filter_placeholder() }),
      "dune",
    );

    await waitFor(() =>
      expect(requests.at(-1)?.searchParams.get("q")).toBe("dune"),
    );
  });

  it("says so when the library has no saga going", async () => {
    serve({ inProgress: [], waiting: [], finished: [] });

    renderWithQuery(SagasView, { modeSwitch });

    expect(await screen.findByText(m.media_sagas_empty())).toBeTruthy();
  });

  describe("in the V2", () => {
    beforeEach(() => applyUiVersion(true));
    afterEach(() => applyUiVersion(false));

    it("filters by state, the finished ones then unfolded", async () => {
      serve();
      const user = userEvent.setup();
      renderWithQuery(SagasView, { modeSwitch });
      await screen.findByText("Dune");

      await user.click(
        screen.getByRole("button", { name: `${m.media_sagas_finished()} 1` }),
      );

      expect(
        await screen.findByRole("list", { name: m.media_sagas_finished() }),
      ).toBeTruthy();
      expect(screen.queryByText("Dune")).toBeNull();
    });

    it("leads to each work from its segment, and names it when pointed at", async () => {
      serve();
      const user = userEvent.setup();
      renderWithQuery(SagasView, { modeSwitch });
      await screen.findByText("Dune");

      const segment = screen.getByRole("link", {
        name: "Dune : Deuxième partie",
      });
      expect(segment.getAttribute("href")).toBe("/app/media/movie/693134");

      expect(screen.queryByText("Dune : Deuxième partie")).toBeNull();
      segment.focus();
      expect(await screen.findByText("Dune : Deuxième partie")).toBeTruthy();
      await user.tab();
    });

    it("finishes every work already out, after saying which were dropped", async () => {
      const finished: unknown[] = [];
      const first = work("1", "Chapter 1", { status: "COMPLETED" });
      const second = work("2", "Chapter 2", { status: "DROPPED" });
      const third = work("3", "Chapter 3");
      const announced = work("4", "Chapter 4", { upcoming: true });
      server.use(
        http.get(apiUrl("/media/sagas"), () =>
          HttpResponse.json({
            inProgress: [
              saga("Wick", [first, second, third, announced], third),
            ],
            waiting: [],
            finished: [],
          }),
        ),
        http.put(apiUrl("/media"), async ({ request }) => {
          const body = (await request.json()) as {
            sourceId: string;
            status: string;
          };
          finished.push([body.sourceId, body.status]);
          return HttpResponse.json({});
        }),
      );
      const user = userEvent.setup();
      renderWithQuery(SagasView, { modeSwitch });

      await user.click(
        await screen.findByRole("button", { name: m.common_more_actions() }),
      );
      await user.click(
        await screen.findByRole("menuitem", {
          name: m.media_saga_finish_all(),
        }),
      );
      const dialog = await screen.findByRole("dialog");
      expect(
        within(dialog).getByText(
          m.library_saga_finish_dropped({ titles: "Chapter 2" }),
        ),
      ).toBeTruthy();
      expect(finished).toEqual([]);

      await user.click(
        within(dialog).getByRole("button", { name: m.common_confirm() }),
      );
      await waitFor(() =>
        expect(finished).toEqual([
          ["2", "COMPLETED"],
          ["3", "COMPLETED"],
        ]),
      );
    });

    it("finishes an anime season through its episodes, a dropped one taken up again first", async () => {
      const calls: unknown[] = [];
      const season = work("7", "Season 1", {
        type: "ANIME",
        status: "DROPPED",
      });
      server.use(
        http.get(apiUrl("/media/sagas"), () =>
          HttpResponse.json({
            inProgress: [
              saga("Titans", [season, work("8", "Season 2")], season),
            ],
            waiting: [],
            finished: [],
          }),
        ),
        http.put(apiUrl("/media"), async ({ request }) => {
          const body = (await request.json()) as {
            sourceId: string;
            status: string;
          };
          calls.push([body.sourceId, body.status]);
          return HttpResponse.json({ id: `entry-${body.sourceId}` });
        }),
        http.post(apiUrl("/media/entries/bulk"), async ({ request }) => {
          calls.push(await request.json());
          return HttpResponse.json({ updated: 0, skipped: 1, next: null });
        }),
      );
      const user = userEvent.setup();
      renderWithQuery(SagasView, { modeSwitch });

      await user.click(
        await screen.findByRole("button", { name: m.common_more_actions() }),
      );
      await user.click(
        await screen.findByRole("menuitem", {
          name: m.media_saga_finish_all(),
        }),
      );
      await user.click(
        await screen.findByRole("button", { name: m.common_confirm() }),
      );

      await waitFor(() =>
        expect(calls).toEqual([
          ["7", "PLANNED"],
          { ids: ["entry-7"], status: "COMPLETED" },
          ["8", "COMPLETED"],
        ]),
      );
      // The season has no episode known yet: it isn't counted as done.
      await waitFor(() =>
        expect(toast.items.at(-1)?.message).toBe(
          `${m.library_bulk_done_one({ count: 1 })} · ${m.library_bulk_skipped({ count: 1 })}`,
        ),
      );
    });

    it.each([false, true])(
      "offers nothing on a saga with nothing left to finish (phone: %s)",
      async (compact) => {
        layout.compact = compact;
        const seen = work("1", "Chapter 1", { status: "COMPLETED" });
        const announced = work("2", "Chapter 2", { upcoming: true });
        server.use(
          http.get(apiUrl("/media/sagas"), () =>
            HttpResponse.json({
              inProgress: [],
              waiting: [saga("Wick", [seen, announced], announced)],
              finished: [],
            }),
          ),
        );
        renderWithQuery(SagasView, { modeSwitch });

        const title = await screen.findByText("Wick");
        expect(
          screen.queryByRole("button", { name: m.common_more_actions() }),
        ).toBeNull();

        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        await fireEvent.pointerDown(title, { pointerType: "touch" });
        vi.advanceTimersByTime(1000);
        vi.useRealTimers();
        await tick();
        expect(screen.queryByRole("dialog")).toBeNull();
      },
    );

    it("lists the works on a phone, from the row's menu", async () => {
      layout.compact = true;
      serve();
      const user = userEvent.setup();
      renderWithQuery(SagasView, { modeSwitch });
      await screen.findByText("Dune");

      await user.click(
        screen.getAllByRole("button", { name: m.common_more_actions() })[0],
      );

      const sheet = await screen.findByRole("dialog", { name: "Dune" });
      expect(within(sheet).getAllByRole("link")).toHaveLength(2);
      expect(
        within(sheet).getByRole("button", { name: m.library_saga_add_next() }),
      ).toBeTruthy();
    });
  });
});
