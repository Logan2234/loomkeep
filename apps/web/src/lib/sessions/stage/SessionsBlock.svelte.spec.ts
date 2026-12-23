import { BOOK_SESSIONS } from "#lib/books/book-sessions.js";
import { GAME_SESSIONS } from "#lib/games/game-sessions.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Component } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import SessionsBlock from "./SessionsBlock.svelte";

const empty = {
  items: [],
  hasMore: false,
  totalSessions: 0,
  totalTrackedMinutes: 0,
  weekMinutes: 0,
  weekSessions: 0,
  weekDays: [],
};
const reading = (id: string, startPage: number | null, pagesRead: number) => ({
  id,
  readingId: "r1",
  readingNumber: 1,
  durationMinutes: 45,
  pagesRead,
  startPage,
  endPage: startPage === null ? null : startPage + pagesRead,
  notes: `Souvenir ${id}`,
  occurredAt: "2026-10-01T12:00:00Z",
});
const READING = {
  number: 1,
  status: "ACTIVE" as const,
  sessionCount: 3,
  trackedMinutes: 135,
};

let sent: { method: string; path: string; body: unknown }[];

function serve(domain: "books" | "games", summary: object) {
  const record = async ({ request }: { request: Request }) => {
    sent.push({
      method: request.method,
      path: new URL(request.url).pathname.replace(/^\/api/, ""),
      body: await request.json(),
    });
    return HttpResponse.json({});
  };

  server.use(
    http.get(apiUrl(`/${domain}/entries/entry/sessions`), () =>
      HttpResponse.json(summary),
    ),
    http.post(apiUrl(`/${domain}/entries/entry/sessions`), record),
    http.patch(apiUrl(`/${domain}/sessions/:id`), record),
    http.post(apiUrl("/session-timer/finish"), record),
  );
}

type Block = { add(): void; finish(seconds: number): void };

function renderBook(status: string, summary: object = empty) {
  serve("books", summary);
  const { instance } = renderWithQuery(
    SessionsBlock as unknown as Component,
    {
      domain: BOOK_SESSIONS,
      entry: { id: "entry", status },
      title: "Le Hobbit",
      cycles: [READING],
      detailKey: ["detail"],
      book: { pageCount: 310, currentPage: 142 },
      figures: () => [{ value: "2 h 15", label: "lecture en cours" }],
    } as never,
  );
  return { block: instance() as unknown as Block, user: userEvent.setup() };
}

const save = () => screen.getByRole("button", { name: m.session_save() });
const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLInputElement;

beforeEach(() => {
  sent = [];
  applyUiVersion(true);
});
afterEach(() => applyUiVersion(false));

describe("a book's session", () => {
  it("asks for the page reached, from the last one", async () => {
    const { block, user } = renderBook("READING");
    block.add();

    const page = await screen.findByRole("textbox", {
      name: m.book_session_end_page(),
    });
    await user.click(page);
    await user.clear(page);
    await user.type(page, "166");
    expect(
      screen.getByText(m.session_pages_gained_many({ count: 24 })),
    ).toBeTruthy();
    await user.click(save());

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({
      startPage: 142,
      endPage: 166,
      durationMinutes: 0,
    });
  });

  it("lets the first page be moved", async () => {
    const { block, user } = renderBook("READING");
    block.add();

    await user.click(
      await screen.findByRole("button", {
        name: m.session_pages_out_of({ total: 310, start: 142 }),
      }),
    );
    const start = field(m.book_session_start_page());
    await user.click(start);
    await user.clear(start);
    await user.type(start, "150");
    await user.click(save());

    await waitFor(() =>
      expect(sent[0]?.body).toMatchObject({ startPage: 150, endPage: 152 }),
    );
  });

  it("starts a finished book over from its first page", async () => {
    const { block, user } = renderBook("READ");
    block.add();

    expect(
      await screen.findByText(m.session_cycle_restart_book_help()),
    ).toBeTruthy();
    await user.click(save());

    await waitFor(() =>
      expect(sent[0]?.body).toMatchObject({
        startPage: 0,
        endPage: 10,
        cycleAction: "RESTART",
      }),
    );
  });

  it("doesn't ask for the length the timer measured", async () => {
    const { block, user } = renderBook("READING");
    block.finish(45 * 60);

    expect(
      await screen.findByText(m.session_timed({ time: "45 min" })),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: m.session_when() })).toBeNull();
    await user.click(save());

    await waitFor(() => expect(sent[0]?.path).toBe("/session-timer/finish"));
    expect(sent[0].body).toEqual({ notes: null, startPage: 142, endPage: 152 });
  });
});

describe("a game's session", () => {
  it("asks how long, and suggests an hour", async () => {
    serve("games", { ...empty, activePlaythrough: null });
    const { instance } = renderWithQuery(
      SessionsBlock as unknown as Component,
      {
        domain: GAME_SESSIONS,
        entry: { id: "entry", status: "PLAYING" },
        title: "Outer Wilds",
        cycles: [],
        detailKey: ["detail"],
        figures: () => [],
      } as never,
    );
    const user = userEvent.setup();
    (instance() as unknown as Block).add();

    expect(await screen.findByText(m.session_played_for())).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.session_duration_increase() }),
    );
    await user.click(save());

    await waitFor(() =>
      expect(sent[0]?.body).toMatchObject({ durationMinutes: 75 }),
    );
  });
});

describe("the sessions of a work", () => {
  const summary = {
    ...empty,
    items: [
      reading("a", 118, 24),
      reading("b", null, 12),
      reading("c", 80, 10),
    ],
    totalSessions: 3,
    totalTrackedMinutes: 135,
  };

  it("shows the last two, and all of them once asked", async () => {
    const { user } = renderBook("READING", summary);

    expect(await screen.findByText("Souvenir a")).toBeTruthy();
    expect(screen.queryByText("Souvenir c")).toBeNull();

    await user.click(screen.getByRole("button", { name: m.common_view_all() }));
    const dialog = within(
      await screen.findByRole("dialog", {
        name: m.session_yours_of({ title: "Le Hobbit" }),
      }),
    );
    expect(await dialog.findByText("Souvenir c")).toBeTruthy();
    expect(dialog.getByText("lecture en cours")).toBeTruthy();
  });

  it("corrects a bare count of pages as a count", async () => {
    const { user } = renderBook("READING", summary);

    await user.click(
      await screen.findByRole("button", { name: m.common_view_all() }),
    );
    const menus = await screen.findAllByRole("button", {
      name: /, actions$/,
    });
    await user.click(menus[1]);
    await user.click(
      await screen.findByRole("menuitem", { name: m.session_edit() }),
    );
    expect(
      (
        (await screen.findByRole("textbox", {
          name: m.book_session_pages(),
        })) as HTMLInputElement
      ).value,
    ).toBe("12");
    await user.click(save());

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: "PATCH",
      path: "/books/sessions/b",
      body: { pagesRead: 12, startPage: null, endPage: null },
    });
  });
});
