import type { LibraryItemView } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LibraryEntrySheet from "./LibraryEntrySheet.svelte";

const item: LibraryItemView = {
  href: "/app/books/1",
  title: "Dune",
  subtitle: null,
  imageUrl: null,
  status: { value: "READING", label: "Reading", cls: "" },
  ownership: "NONE",
  ownershipSource: null,
  reviewTarget: { type: "BOOK", id: "item" },
  rating: null,
  favorite: false,
  progress: null,
  length: null,
  position: null,
  onHold: null,
  finishedAt: null,
  releaseYear: null,
};

const STATUSES = [
  { value: "READING", label: "Reading" },
  { value: "READ", label: "Read" },
];

function renderSheet(overrides: Partial<Record<string, unknown>> = {}) {
  const props = {
    item,
    statusOptions: STATUSES,
    onFavorite: vi.fn(),
    onStatus: vi.fn(),
    onReview: vi.fn(),
    onSelect: vi.fn(),
    onclose: vi.fn(),
    ...overrides,
  };
  render(LibraryEntrySheet, props);
  return props;
}

describe("LibraryEntrySheet", () => {
  it("favorites the entry, then closes", async () => {
    const props = renderSheet();

    await userEvent.click(
      screen.getByRole("button", { name: m.common_favorite_add() }),
    );

    expect(props.onFavorite).toHaveBeenCalledWith(true);
    await waitFor(() => expect(props.onclose).toHaveBeenCalled());
  });

  it("changes the status", async () => {
    const props = renderSheet();

    await userEvent.click(screen.getByRole("button", { name: "Read" }));

    expect(props.onStatus).toHaveBeenCalledWith("READ");
  });

  it("leaves the status alone when the current one is picked", async () => {
    const props = renderSheet();

    await userEvent.click(screen.getByRole("button", { name: "Reading" }));

    expect(props.onStatus).not.toHaveBeenCalled();
  });

  it("offers no status or review for an unreleased entry", () => {
    renderSheet({ item: { ...item, upcoming: true }, statusOptions: [] });

    expect(screen.queryByRole("group", { name: m.common_status() })).toBeNull();
    expect(
      screen.queryByRole("button", { name: m.library_entry_review() }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: m.common_select() }),
    ).toBeTruthy();
  });
});

describe("LibraryEntrySheet, V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  // A series is "in progress" by what was watched: not a choice, still shown.
  it("shows the status in use beside the ones to pick", async () => {
    const props = renderSheet({
      item: { ...item, status: { value: "WATCHING", label: "Watching" } },
    });

    const current = screen.getByRole("button", { name: "Watching" });
    expect(current.getAttribute("aria-pressed")).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Read" }));
    expect(props.onStatus).toHaveBeenCalledWith("READ");
  });
});
