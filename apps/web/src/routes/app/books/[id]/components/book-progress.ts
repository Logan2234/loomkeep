import type { BookEntryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import {
  dayLabel,
  sentences,
  spanLabel,
  type WorkProgressWords,
} from "#lib/work/stage/progress-words.js";

/** How far the viewer is in a book, in the pages of their edition. */
export function bookProgress(
  entry: Pick<
    BookEntryDto,
    "status" | "currentPage" | "referencePageCount" | "readings"
  > | null,
  /** At the viewer's pace, YYYY-MM-DD. */
  estimatedEnd: string | null,
  now: Date,
): WorkProgressWords | null {
  if (!entry) return null;

  const words = { share: null, waiting: 0, done: false, text: null };
  const { currentPage: page, referencePageCount: total } = entry;

  if (entry.status === "READ") {
    const last = entry.readings.find((r) => r.status === "COMPLETED");
    const recap = [
      total && m.work_friends_pages({ count: total }),
      last?.startedAt && last.finishedAt
        ? spanLabel(last.startedAt, last.finishedAt)
        : null,
    ]
      .filter(Boolean)
      .join(", ");
    return {
      ...words,
      done: true,
      share: 1,
      title: m.work_book_finished(),
      text: recap ? `${recap}.` : null,
    };
  }

  const share = total ? Math.min(1, page / total) : null;

  if (entry.status === "DROPPED") {
    return {
      ...words,
      share,
      title: m.work_dropped(),
      text: page > 0 ? m.work_dropped_at_page({ page }) : null,
    };
  }

  if (entry.status === "PAUSED") {
    return {
      ...words,
      share,
      title: m.media_status_paused(),
      text: sentences(
        page > 0 && `${m.book_page_reached({ page })}.`,
        total !== null &&
          total > page &&
          m.work_left_once_resumed({
            amount: m.work_friends_pages({ count: total - page }),
          }),
      ),
    };
  }

  if (page === 0) {
    return total
      ? { ...words, share, title: m.work_pages_to_read({ count: total }) }
      : null;
  }

  return {
    ...words,
    share,
    title: m.book_page_reached({ page }),
    text: sentences(
      total !== null &&
        total > page &&
        m.work_pages_still({ count: total - page }),
      estimatedEnd && m.work_pace_finish({ date: dayLabel(estimatedEnd, now) }),
    ),
  };
}
