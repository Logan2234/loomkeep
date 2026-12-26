import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import CoverShelf, { type ShelfItem } from "./CoverShelf.svelte";

const works = ["Andor", "Silo", "Severance", "Lost"];
const seen = vi.fn();

const shelf = (size: { width: number; height: number }, over = {}) =>
  renderWithQuery(CoverShelf<string>, {
    items: works,
    keyOf: (title: string) => title,
    itemOf: (title: string): ShelfItem => ({
      href: `/app/${title}`,
      title,
      imageUrl: null,
      detail: `${title}, in full`,
      rowDetail: `${title}, short`,
      action: {
        icon: "check",
        label: `Seen ${title}`,
        busy: false,
        onclick: () => seen(title),
      },
    }),
    size,
    loading: false,
    empty: "Nothing",
    label: "Shelf",
    ...over,
  });

describe("CoverShelf", () => {
  it("sets the covers side by side once there is room, every work reachable", () => {
    shelf({ width: 560, height: 320 });

    for (const title of works)
      expect(screen.getByText(`${title}, in full`)).toBeTruthy();
    expect(screen.queryByText("Andor, short")).toBeNull();
  });

  it("turns into as many rows as fit in a narrow block, with their short words", () => {
    // 208 - 70 of title and padding: two rows of 57, and the gap between them.
    shelf({ width: 271, height: 208 });

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Andor, short")).toBeTruthy();
  });

  it("keeps each work's button apart from its link", async () => {
    shelf({ width: 560, height: 320 });

    const button = screen.getByRole("button", { name: "Seen Silo" });
    expect(button.closest("a")).toBeNull();
    await userEvent.click(button);
    expect(seen).toHaveBeenCalledExactlyOnceWith("Silo");
  });

  it("follows the display picked for the phone, whatever the size", () => {
    shelf({ width: 560, height: 320 }, { display: "rows" });

    expect(screen.getByText("Andor, short")).toBeTruthy();
  });
});
