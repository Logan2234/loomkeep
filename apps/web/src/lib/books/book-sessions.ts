import {
  createBookSession,
  deleteBookSession,
  getBookSessions,
  updateBookSession,
} from "#lib/api/books.js";
import type {
  BookReadingDto,
  BookSessionDto,
  BookSessionSummaryDto,
  CreateBookSessionDto,
  UpdateBookSessionDto,
} from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { m } from "#lib/paraglide/messages.js";
import type { SessionDomainAdapter } from "#lib/sessions/session-domain.js";

export const BOOK_SESSIONS: SessionDomainAdapter<
  BookSessionDto,
  BookReadingDto,
  BookSessionSummaryDto,
  CreateBookSessionDto,
  UpdateBookSessionDto
> = {
  timerDomain: "BOOKS",
  doneStatus: "READ",
  quickDurations: [15, 30, 45, 60],
  defaultDuration: 0,
  durationRequired: false,
  emptyArt: "book",
  keys: {
    root: keys.books.sessionsRoot,
    page: keys.books.sessions,
    stats: keys.stats.books,
  },
  api: {
    list: getBookSessions,
    create: createBookSession,
    update: updateBookSession,
    remove: deleteBookSession,
  },
  cycleNumber: (session) => session.readingNumber,
  activeCycle: (summary) => summary.activeReading,
  restoreBody: (session) =>
    session.startPage === null
      ? { pagesRead: session.pagesRead }
      : { startPage: session.startPage, endPage: session.endPage! },
  messages: {
    again: m.session_again_book,
    resume: m.session_resume_book,
    historyOnly: m.session_history_only,
    amount: {
      of: (session) => session.pagesRead,
      label: (count) => m.work_friends_pages({ count }),
    },
    cycleHelp: m.book_cycle_explainer,
    cycleDone: m.session_cycle_done_book,
    rowLabel: (session) =>
      session.startPage === null
        ? m.book_session_history_quantity({ count: session.pagesRead })
        : m.book_session_history_range({
            start: session.startPage,
            end: session.endPage!,
          }),
    addShort: m.book_session_add_short,
    addTitle: m.book_session_add_title,
    notesPlaceholder: m.book_session_notes_placeholder,
    historyDescription: (count) =>
      count === 1
        ? m.book_session_history_grouped_one()
        : m.book_session_history_grouped_many({ count }),
    historyItem: (session) =>
      session.readingNumber === null
        ? m.book_session_history_standalone({ count: session.pagesRead })
        : session.startPage === null
          ? m.book_session_history_quantity({ count: session.pagesRead })
          : m.book_session_history_range({
              start: session.startPage,
              end: session.endPage!,
            }),
    cycle: (number) => m.book_cycle_current({ number }),
    completed: (count) =>
      count === 1
        ? m.book_cycle_completed_one()
        : m.book_cycle_completed_many({ count }),
    completedDetail: (reading) =>
      m.book_cycle_completed_detail({
        number: reading.number,
        count: reading.referencePageCount ?? reading.currentPage,
      }),
    restart: m.session_cycle_restart_book,
    restartHelp: m.session_cycle_restart_book_help,
    continue: m.session_cycle_continue_book,
    continueHelp: m.session_cycle_continue_book_help,
    historyOnlyHelp: m.session_cycle_history_only_book_help,
  },
};
