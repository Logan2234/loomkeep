import { cardBar, cardLine } from "#lib/library/card-line.js";
import type { LibraryItemView } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import { formatDate } from "#lib/ui/format.js";
import { describe, expect, it } from "vitest";

const work = (over: Partial<LibraryItemView> = {}): LibraryItemView => ({
  href: "/app/media/series/1",
  title: "Silo",
  subtitle: null,
  imageUrl: null,
  status: { value: "WATCHING", label: "In progress", cls: "" },
  ownership: "NONE",
  ownershipSource: null,
  reviewTarget: { type: "MEDIA", id: "1" },
  rating: null,
  favorite: false,
  progress: null,
  length: null,
  position: null,
  onHold: null,
  finishedAt: null,
  releaseYear: null,
  ...over,
});

const status = (value: string, label = value) => ({ value, label, cls: "" });
const half = { percent: 50, label: "" };
const position = { text: "8 / 16 episodes", short: "8/16" };

describe("cardLine", () => {
  it("says how long a work not started is, or its status without a length", () => {
    const planned = status("PLANNED", "To watch");
    expect(cardLine(work({ status: planned, length: "2 h 49" })).text).toBe(
      "2 h 49",
    );
    expect(cardLine(work({ status: planned })).text).toBe("To watch");
  });

  it("says how far a work under way got, or that it is one", () => {
    expect(cardLine(work({ position, progress: half, rating: 8 }))).toEqual({
      text: "8 / 16 episodes",
      rating: undefined,
    });
    // A series just added as in progress: its length would hide that.
    expect(cardLine(work({ length: "16 episodes" })).text).toBe("In progress");
  });

  it("says a series is up to date rather than count it in full", () => {
    const upToDate = work({
      status: status("UP_TO_DATE", "Up to date"),
      position,
      progress: { ...half, percent: 100 },
      rating: 8,
    });
    expect(cardLine(upToDate)).toEqual({ text: "Up to date", rating: 8 });
    expect(cardBar(upToDate)).toBeNull();
  });

  it("says a series is being rewatched, and how far", () => {
    const again = status("REWATCHING", "Rewatching");
    expect(cardLine(work({ status: again, position, rating: 9 }))).toEqual({
      icon: "refresh",
      text: m.library_card_on_hold({
        status: "Rewatching",
        position: position.short,
      }),
    });
    expect(cardLine(work({ status: again })).text).toBe("Rewatching");
    expect(cardBar(work({ status: again, progress: half }))).toEqual({
      percent: 50,
      stopped: false,
    });
  });

  it("says a work is paused or without an end before how far it got", () => {
    const hours = { text: "38 h played", short: "38 h" };
    const line = (value: string, label: string) =>
      cardLine(work({ status: status(value, label), position: hours }));
    expect(line("PAUSED", "Paused")).toEqual({
      icon: "pause",
      text: m.library_card_on_hold({ status: "Paused", position: "38 h" }),
    });
    expect(line("ONGOING", "Ongoing").icon).toBe("infinity");
    expect(
      cardBar(work({ status: status("PAUSED"), progress: half }))?.stopped,
    ).toBe(true);
  });

  it("says how long a work in progress was left alone", () => {
    expect(
      cardLine(work({ position, idle: "5 weeks without playing" })),
    ).toEqual({ icon: "hourglass", text: "5 weeks without playing" });
  });

  it("keeps the rating of a work under way that counts nothing", () => {
    expect(
      cardLine(
        work({
          status: status("PLAYING"),
          position: { text: "38 h played", short: "38 h" },
          rating: 9,
        }),
      ),
    ).toEqual({ text: "38 h played", rating: 9 });
  });

  it("puts what stopped it first", () => {
    expect(cardLine(work({ position, onHold: "ghost" }))).toEqual({
      icon: "ghost",
      text: m.library_card_on_hold({
        status: m.media_status_ghost(),
        position: "8/16",
      }),
    });
    expect(
      cardLine(work({ status: status("DROPPED", "Dropped"), position })).text,
    ).toBe(m.library_card_on_hold({ status: "Dropped", position: "8/16" }));
  });

  it("rates a finished work, or dates it", () => {
    const read = status("READ", "Read");
    const finishedAt = "2020-03-12T10:00:00.000Z";
    expect(cardLine(work({ status: read, rating: 9, finishedAt })).text).toBe(
      "★ 9",
    );
    expect(cardLine(work({ status: read, finishedAt })).text).toBe(
      m.library_card_finished({
        date: formatDate(finishedAt, {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      }),
    );
    expect(cardLine(work({ status: read })).text).toBe("Read");
  });

  it("keeps an album's artists whatever its status, with its rating", () => {
    expect(
      cardLine(
        work({ status: status("LISTENED"), byline: "Miles Davis", rating: 10 }),
      ),
    ).toEqual({ text: "Miles Davis", rating: 10 });
  });
});

describe("cardBar", () => {
  it("only shows for a work begun and not finished", () => {
    expect(cardBar(work({ progress: half }))).toEqual({
      percent: 50,
      stopped: false,
    });
    expect(cardBar(work({ progress: { ...half, percent: 0 } }))).toBeNull();
    expect(cardBar(work({ progress: { ...half, percent: 100 } }))).toBeNull();
    expect(
      cardBar(work({ progress: half, status: status("COMPLETED") })),
    ).toBeNull();
  });

  it("goes grey once it stopped", () => {
    expect(cardBar(work({ progress: half, onHold: "paused" }))?.stopped).toBe(
      true,
    );
    expect(
      cardBar(work({ progress: half, status: status("DROPPED") }))?.stopped,
    ).toBe(true);
  });
});
