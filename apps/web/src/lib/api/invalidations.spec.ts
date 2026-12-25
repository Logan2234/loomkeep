import { describe, expect, it } from "vitest";
import { invalidate } from "./invalidations";
import { keys } from "./keys";

describe("invalidate.libraryEntry", () => {
  // Adding, changing or removing a work from its page only refetched that
  // page: back in the library within the 30 s staleTime, the list, its counts
  // and the home widgets still showed the old state (audit 2026-11-17, BUG-49).
  it("refreshes the library alongside the page, as quick add does", () => {
    const detail = ["books", "detail", "OL1W"] as const;

    expect(invalidate.libraryEntry(detail)).toEqual(
      expect.arrayContaining([detail, keys.library.all()]),
    );
  });

  // The home widgets, the stats and the calendar showed the entry's old
  // state until their own refetch (audit 2026-11-17, REF-07).
  it("refreshes every screen that shows the entry", () => {
    expect(invalidate.libraryEntry(keys.media.detail("MOVIE", "1"))).toEqual(
      expect.arrayContaining([
        keys.home.all(),
        keys.stats.all(),
        keys.calendar.upcoming(),
      ]),
    );
  });
});

describe("invalidate.library", () => {
  // The home widgets of the other domains and the "already tracked" flags
  // live under their own domain's key, which "library" doesn't cover.
  it("refreshes what shows the library outside its own pages", () => {
    const touched = JSON.stringify(invalidate.library());

    for (const key of [
      keys.home.all(),
      keys.stats.all(),
      keys.calendar.upcoming(),
      keys.books.readingAll(),
      keys.books.readingGoals(),
      keys.games.playingAll(),
      keys.music.toListenAll(),
      keys.savedViews.contents(),
      keys.games.tracked(),
    ])
      expect(touched).toContain(JSON.stringify(key));
  });

  it("is part of a session, which can finish the work", () => {
    expect(
      invalidate.session(
        keys.books.sessionsRoot("e1"),
        keys.books.detail("OPEN_LIBRARY", "OL1W"),
      ),
    ).toEqual(expect.arrayContaining([...invalidate.library()]));
  });
});

describe("invalidate.all", () => {
  it("joins what several entities touched", () => {
    expect(
      invalidate.all(invalidate.lists(), invalidate.sessionTimer()),
    ).toEqual([keys.lists.editable(), keys.sessionTimer.current()]);
  });
});

describe("invalidate.streamingServices", () => {
  // The discovery shelves aren't keyed by the services (an optimistic list
  // in the key races the save), so a save must refetch them.
  it("refreshes the search page's discovery shelves", () => {
    expect(invalidate.streamingServices()).toEqual(
      expect.arrayContaining([keys.catalog.discover()]),
    );
  });
});
