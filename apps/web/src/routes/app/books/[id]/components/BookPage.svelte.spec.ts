import type {
  BookDetailDto,
  BookEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  applyUiVersion(true);
  server.use(
    http.get(apiUrl("/session-timer"), () => HttpResponse.json(null)),
    http.get(apiUrl("/books/entries/entry/sessions"), () =>
      HttpResponse.json({
        items: [],
        hasMore: false,
        totalSessions: 0,
        totalTrackedMinutes: 0,
        totalPagesRead: 0,
        weekMinutes: 0,
        weekSessions: 0,
        weekDays: [],
        monthMinutes: 0,
        activeReading: null,
        averagePagesPerDay: null,
        estimatedCompletionDate: null,
        completionSuggested: false,
      }),
    ),
    http.get(apiUrl("/reviews/*"), () => HttpResponse.json(null)),
  );
});
afterEach(() => applyUiVersion(false));

function renderPage(entry: BookEntryDto | null = ENTRY) {
  const onEdition = vi.fn();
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
    reviewMeta: "",
    onAdd: vi.fn(),
    onPatch: vi.fn(),
    onRemove: vi.fn(),
    onShare: vi.fn(),
    onEnlargeCover: vi.fn(),
  });
  return { onEdition, user: userEvent.setup() };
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

  it("switches to another edition from the details", async () => {
    const { user, onEdition } = renderPage();

    await user.click(
      screen.getByRole("combobox", { name: new RegExp(m.common_language()) }),
    );
    await user.click(await screen.findByRole("option", { name: "Anglais" }));
    expect(onEdition).toHaveBeenCalledExactlyOnceWith("OL2M");
  });
});
