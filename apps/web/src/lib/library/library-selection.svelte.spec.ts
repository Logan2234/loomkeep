import { describe, expect, it } from "vitest";
import { LibrarySelectionState } from "./library-selection.svelte";

const IDS = ["a", "b", "c", "d"];
const selectionOf = (loaded: string[], total = loaded.length) =>
  new LibrarySelectionState<string>({
    keyOf: (id) => id,
    loaded: () => loaded,
    total: () => total,
  });
const picked = (selection: LibrarySelectionState<string>) =>
  selection.target({}).ids;

describe("LibrarySelectionState", () => {
  it("picks a range from the last entry toggled, whichever way", () => {
    const selection = selectionOf(IDS);
    selection.toggle("c", false);
    selection.toggle("a", true);
    expect(picked(selection)?.sort()).toEqual(["a", "b", "c"]);
    selection.toggle("b", false);
    expect(selection.count).toBe(2);
    expect(selection.someLoaded).toBe(true);
  });

  it("goes from the loaded entries to all the filters match, then to none", () => {
    const selection = selectionOf(IDS, 60);
    selection.selectAll.onclick();
    expect(selection.count).toBe(4);
    expect(selection.moreMatching).toBe(true);

    selection.selectAll.onclick();
    expect(selection.count).toBe(60);
    expect(selection.target({ favorite: true })).toEqual({
      filters: { favorite: true },
    });

    selection.selectAll.onclick();
    expect(selection.count).toBe(0);
  });

  it("falls back to the loaded entries when one is unticked from all of them", () => {
    const selection = selectionOf(IDS, 60);
    selection.allMatching = true;
    selection.toggle("a", false);
    expect(picked(selection)).toEqual(["b", "c", "d"]);
  });

  it("hides what's being removed until it's undone", () => {
    const selection = selectionOf(IDS);
    selection.start("b");
    selection.hidePicked();
    selection.exit();
    expect(selection.active).toBe(false);
    expect(selection.shown).toEqual(["a", "c", "d"]);
    selection.unhide();
    expect(selection.shown).toEqual(IDS);
  });
});
