import type { LibraryItemView } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import LibraryCard from "./LibraryCard.svelte";

const show = (over: Partial<LibraryItemView>, selecting = false) =>
  render(LibraryCard, {
    item: {
      href: "/app/media/series/1",
      title: "Silo",
      subtitle: null,
      imageUrl: null,
      status: { value: "COMPLETED", label: "Completed", cls: "" },
      ownership: "NONE",
      ownershipSource: null,
      reviewTarget: { type: "MEDIA", id: "1" },
      rating: null,
      favorite: false,
      progress: null,
      length: null,
      position: null,
      onHold: false,
      finishedAt: null,
      releaseYear: null,
      ...over,
    },
    selecting,
    onSelect: vi.fn(),
  });

describe("LibraryCard", () => {
  it("counts the viewings from the second one", () => {
    show({ timesSeen: 3 });
    expect(screen.getByText("3×")).toBeTruthy();
    expect(
      screen.getByRole("link", {
        name: `Silo · ${m.work_seen_times({ count: 3 })}`,
      }),
    ).toBeTruthy();
  });

  it("says nothing of a title seen once, or where viewings aren't counted", () => {
    show({ timesSeen: 1 });
    show({});
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it("gives the corner to the tick while selecting", () => {
    show({ timesSeen: 3 }, true);
    expect(screen.queryByText("3×")).toBeNull();
  });

  it("names a favorite as one", () => {
    show({ favorite: true });
    expect(
      screen.getByRole("link", { name: `Silo · ${m.common_favorite()}` }),
    ).toBeTruthy();
  });
});
