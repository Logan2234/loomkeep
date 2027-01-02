import type {
  BookDetailDto,
  BookEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { cleanup, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import BookPage from "./BookPage.svelte";

const DETAIL: BookDetailDto = {
  source: "OPEN_LIBRARY",
  sourceId: "OL1W",
  title: "Le Hobbit",
  authors: ["J. R. R. Tolkien"],
  authorRefs: [],
  year: 1937,
  coverUrl: null,
  isAdult: false,
  overview: null,
  subtitle: null,
  publisher: "Christian Bourgois",
  genres: [],
  pageCount: 310,
  editionKey: "OL1M",
  releaseDate: null,
  website: "https://openlibrary.org/works/OL1W",
  sameAuthorBooks: [],
  ratings: [],
  editionCount: null,
  isbn: null,
  series: null,
  seriesKey: null,
  language: "Français",
  firstSentence: "Dans un trou vivait un hobbit.",
  readOnlineUrl: null,
  externalLinks: [],
  commentTargetId: null,
  entry: null,
};

const ENTRY: BookEntryDto = {
  id: "entry",
  book: {
    id: "book",
    title: "Le Hobbit",
    authors: ["J. R. R. Tolkien"],
    coverUrl: null,
    pageCount: 310,
    canonicalSource: "OPEN_LIBRARY",
    sourceId: "OL1W",
    releaseYear: 1937,
  },
  status: "READING",
  rating: null,
  notes: null,
  favorite: false,
  currentPage: 142,
  editionKey: "OL1M",
  referencePageCount: 310,
  trackedReadingMinutes: 0,
  lastSessionAt: null,
  startedAt: null,
  finishedAt: null,
  createdAt: "2026-10-01T00:00:00Z",
  readings: [],
  ownershipStatus: "NONE",
  ownershipSource: null,
  lentOut: false,
  loanActive: false,
  loanPerson: null,
  loanSince: null,
};

beforeEach(() => {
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
        averagePagesPerDay: null,
        estimatedCompletionDate: null,
        completionSuggested: false,
      }),
    ),
    http.get(apiUrl("/reviews/*"), () => HttpResponse.json(null)),
  );
});

function renderPage(entry: BookEntryDto | null = ENTRY) {
  const onEdition = vi.fn();
  const onPatch = vi.fn();
  renderWithQuery(BookPage, {
    detail: DETAIL,
    detailKey: ["detail"],
    entry,
    saga: null,
    sagaKey: ["saga"],
    editions: {
      options: [
        { value: "", label: "Automatique" },
        { value: "OL2M", label: "Anglais" },
      ],
      value: "",
      loading: false,
      onChange: onEdition,
    },
    saving: false,
    onAdd: vi.fn(),
    onPatch,
    onRemove: vi.fn(),
    onShare: vi.fn(),
    onEnlargeCover: vi.fn(),
  });
  return { onEdition, onPatch, user: userEvent.setup() };
}

const button = (name: string) =>
  screen.getAllByRole("button", { name })[0] as HTMLButtonElement;

describe("BookPage", () => {
  it("opens the session on the page reached", async () => {
    const { user } = renderPage();

    await user.click(button(m.book_session_add_short()));
    expect(
      await screen.findByRole("button", {
        name: m.session_pages_out_of({ total: 310, start: 142 }),
      }),
    ).toBeTruthy();
  });

  it("says why no session can be added without a page count", () => {
    renderPage({ ...ENTRY, referencePageCount: null });

    expect(button(m.book_session_add_short()).disabled).toBe(true);
    expect(button(m.session_timer_short()).disabled).toBe(true);
    expect(screen.getByText(m.book_session_reference_missing())).toBeTruthy();
  });

  it("offers to read a finished book again", async () => {
    const { user } = renderPage({ ...ENTRY, status: "READ" });

    await user.click(button(m.work_read_again()));
    expect(
      await screen.findByText(m.session_cycle_restart_book_help()),
    ).toBeTruthy();
  });

  it("pauses a book left alone, and takes it up again", async () => {
    const lastSessionAt = new Date(Date.now() - 36 * 86_400_000).toISOString();
    const left = renderPage({ ...ENTRY, lastSessionAt });
    expect(
      screen.getByText(m.library_idle_read_weeks({ count: 5 })),
    ).toBeTruthy();
    await left.user.click(button(m.library_pause()));
    expect(left.onPatch).toHaveBeenCalledWith({ status: "PAUSED" });
    cleanup();

    const paused = renderPage({ ...ENTRY, status: "PAUSED", lastSessionAt });
    await paused.user.click(button(m.media_resume()));
    expect(paused.onPatch).toHaveBeenCalledWith({ status: "READING" });
  });

  it("writes the pages per day as the language does", async () => {
    const locale = getLocale();
    onTestFinished(() => overwriteGetLocale(() => locale));
    overwriteGetLocale(() => "fr");
    server.use(
      http.get(apiUrl("/books/entries/entry/sessions"), () =>
        HttpResponse.json({
          items: [
            {
              id: "s1",
              readingId: "r1",
              readingNumber: 1,
              durationMinutes: 39,
              pagesRead: 42,
              startPage: 100,
              endPage: 142,
              notes: null,
              occurredAt: "2026-12-28T10:00:00Z",
            },
          ],
          hasMore: false,
          totalSessions: 1,
          totalTrackedMinutes: 39,
          weekMinutes: 39,
          weekSessions: 1,
          weekDays: [],
          activeReading: null,
          averagePagesPerDay: 28.2,
          estimatedCompletionDate: null,
          completionSuggested: false,
        }),
      ),
    );
    const { user } = renderPage();

    await user.click(
      await screen.findByRole("button", { name: m.common_view_all() }),
    );
    expect(await screen.findByText("28,2")).toBeTruthy();
  });

  it("switches to another edition from the details", async () => {
    const { user, onEdition } = renderPage();

    await user.click(
      screen.getByRole("combobox", { name: new RegExp(m.common_language()) }),
    );
    await user.click(await screen.findByRole("option", { name: "Anglais" }));
    expect(onEdition).toHaveBeenCalledExactlyOnceWith("OL2M");
  });
});
