import type {
  BookEntryDto,
  GameEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { formatDate } from "#lib/ui/format.js";
import { MAX_SESSION_DURATION_MINUTES } from "@loomkeep/shared/contracts";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import BookSessionDock from "../books/BookSessionDock.svelte";
import GameSessionDock from "../games/GameSessionDock.svelte";

const common = {
  id: "entry",
  rating: null,
  notes: null,
  favorite: false,
  lastSessionAt: null,
  startedAt: null,
  finishedAt: null,
  createdAt: "2026-10-01T00:00:00Z",
  ownershipStatus: "NONE" as const,
  ownershipSource: null,
  lentOut: false,
  loanActive: false,
  loanPerson: null,
  loanSince: null,
};
const game: GameEntryDto = {
  ...common,
  status: "PLAYING",
  playtimeMinutes: 0,
  usualPlaytimeMinutes: null,
  trackedPlaytimeMinutes: 0,
  steamPlaytimeMinutes: null,
  steamSyncedAt: null,
  playthroughs: [],
  releaseAlertsEnabled: false,
  platform: null,
  game: {
    id: "game",
    title: "Game",
    coverUrl: null,
    canonicalSource: "IGDB",
    sourceId: "1",
    releaseYear: null,
  },
};
const book: BookEntryDto = {
  ...common,
  status: "READING",
  currentPage: 0,
  editionKey: null,
  referencePageCount: null,
  trackedReadingMinutes: 0,
  readings: [],
  book: {
    id: "book",
    title: "Book",
    authors: [],
    coverUrl: null,
    pageCount: null,
    canonicalSource: "OPEN_LIBRARY",
    sourceId: "OL1W",
    releaseYear: null,
  },
};

describe("game completion estimate", () => {
  it.each(["PLAYING", "COMPLETED"] as const)(
    "shows the date only while playing (%s)",
    async (status) => {
      server.use(
        http.get(apiUrl("/session-timer"), () => HttpResponse.json(null)),
        http.get(apiUrl("/games/entries/entry/sessions"), () =>
          HttpResponse.json({
            items: [],
            hasMore: false,
            totalSessions: 3,
            totalTrackedMinutes: 180,
            weekMinutes: 0,
            weekSessions: 0,
            weekDays: [],
            monthMinutes: 180,
            activePlaythrough: null,
            estimatedCompletionDate: "2026-11-13",
          }),
        ),
      );
      renderWithQuery(GameSessionDock, {
        entry: { ...game, status },
        detailKey: ["detail"],
      });
      const text = m.completion_estimate_finish({
        date: formatDate("2026-11-13T12:00:00"),
      });

      if (status === "PLAYING") {
        expect(await screen.findByText(text)).toBeTruthy();
      } else {
        await screen.findByRole("button", {
          name: new RegExp(m.session_mine()),
        });
        expect(screen.queryByText(text)).toBeNull();
      }
    },
  );
});

describe("sessions on the page", () => {
  it("keeps the week and history for the My sessions sheet", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl("/session-timer"), () => HttpResponse.json(null)),
      http.get(apiUrl("/games/entries/entry/sessions"), () =>
        HttpResponse.json({
          items: [],
          hasMore: false,
          totalSessions: 3,
          totalTrackedMinutes: 180,
          weekMinutes: 0,
          weekSessions: 0,
          weekDays: [],
          monthMinutes: 180,
          activePlaythrough: null,
          estimatedCompletionDate: null,
        }),
      ),
    );
    renderWithQuery(GameSessionDock, {
      entry: { ...game, status: "PLAYING" },
      detailKey: ["detail"],
    });

    const sessions = await screen.findByRole("button", {
      name: new RegExp(m.session_mine()),
    });
    expect(screen.queryByText(m.common_this_week())).toBeNull();

    await user.click(sessions);

    expect(
      await screen.findByRole("dialog", { name: m.session_mine() }),
    ).toBeTruthy();
    expect(screen.getByText(m.common_this_week())).toBeTruthy();
  });
});

describe("session timer confirmation", () => {
  it.each(["GAMES", "BOOKS"] as const)(
    "bounds the displayed duration for a long %s timer",
    async (domain) => {
      server.use(
        http.get(apiUrl("/session-timer"), () =>
          HttpResponse.json({
            id: "timer",
            domain,
            entryId: "entry",
            startedAt: "2026-10-01T00:00:00Z",
            pausedAt: "2026-10-08T00:00:00Z",
            elapsedSeconds: 600000,
          }),
        ),
        http.get(
          apiUrl(
            `/${domain === "GAMES" ? "games" : "books"}/entries/entry/sessions`,
          ),
          () =>
            HttpResponse.json({
              items: [],
              hasMore: false,
              totalSessions: 0,
              totalMinutes: 0,
              weekDays: [],
              activePlaythrough: null,
              activeReading: null,
            }),
        ),
      );
      if (domain === "GAMES")
        renderWithQuery(GameSessionDock, {
          entry: game,
          detailKey: ["detail"],
        });
      else
        renderWithQuery(BookSessionDock, {
          entry: book,
          detailKey: ["detail"],
        });
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", { name: m.common_finish() }),
      );
      await waitFor(() =>
        expect(
          (
            screen.getByRole("textbox", {
              name: m.session_duration(),
            }) as HTMLInputElement
          ).value,
        ).toBe(String(MAX_SESSION_DURATION_MINUTES)),
      );
    },
  );
});

describe("adding a book session", () => {
  it("sends the pages read with the shared fields", async () => {
    const user = userEvent.setup();
    let body: unknown = null;
    server.use(
      http.get(apiUrl("/session-timer"), () => HttpResponse.json(null)),
      http.get(apiUrl("/books/entries/entry/sessions"), () =>
        HttpResponse.json({
          items: [],
          hasMore: false,
          totalSessions: 0,
          totalTrackedMinutes: 0,
          weekMinutes: 0,
          weekSessions: 0,
          weekDays: [],
          activeReading: null,
          estimatedCompletionDate: null,
        }),
      ),
      http.post(
        apiUrl("/books/entries/entry/sessions"),
        async ({ request }) => {
          body = await request.json();
          return HttpResponse.json({});
        },
      ),
    );
    renderWithQuery(BookSessionDock, {
      entry: { ...book, referencePageCount: 300 },
      detailKey: ["detail"],
    });

    await user.click(
      await screen.findByRole("button", { name: m.book_session_add_short() }),
    );
    await user.click(
      within(
        await screen.findByRole("dialog", { name: m.book_session_add_title() }),
      ).getByRole("button", { name: m.session_save() }),
    );

    await waitFor(() =>
      expect(body).toMatchObject({ durationMinutes: 0, pagesRead: 10 }),
    );
  });
});
