import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { bookProgress } from "./book-progress";

const NOW = new Date(2026, 11, 23, 12);
type Entry = NonNullable<Parameters<typeof bookProgress>[0]>;
const entry = (over: Partial<Entry> = {}): Entry => ({
  status: "READING",
  currentPage: 142,
  referencePageCount: 310,
  readings: [],
  ...over,
});

describe("bookProgress", () => {
  it("says the page, what is left and when it ends", () => {
    const words = bookProgress(entry(), "2027-01-04", NOW)!;
    expect(words.title).toBe(m.book_page_reached({ page: 142 }));
    expect(words.share).toBeCloseTo(142 / 310);
    expect(words.text).toContain(m.work_pages_still({ count: 168 }));
    expect(words.text).toContain("2027");
  });

  it("has a page but no bar without an edition", () => {
    expect(
      bookProgress(entry({ referencePageCount: null }), null, NOW),
    ).toMatchObject({ share: null, text: null });
  });

  it("counts the pages of a book not started", () => {
    expect(
      bookProgress(entry({ status: "TO_READ", currentPage: 0 }), null, NOW),
    ).toMatchObject({
      share: 0,
      title: m.work_pages_to_read({ count: 310 }),
    });
  });

  it("says where a paused book was left, and what it will have left", () => {
    const paused = bookProgress(entry({ status: "PAUSED" }), null, NOW)!;
    expect(paused.title).toBe(m.media_status_paused());
    expect(paused.share).toBeCloseTo(142 / 310);
    expect(paused.text).toContain(m.book_page_reached({ page: 142 }));
    expect(paused.text).toContain(
      m.work_left_once_resumed({
        amount: m.work_friends_pages({ count: 168 }),
      }),
    );
  });

  it("congratulates at the end, whatever the page", () => {
    expect(bookProgress(entry({ status: "READ" }), null, NOW)).toMatchObject({
      done: true,
      share: 1,
      text: `${m.work_friends_pages({ count: 310 })}.`,
    });
  });

  it("says nothing of a book not tracked", () => {
    expect(bookProgress(null, null, NOW)).toBeNull();
  });
});
