import { describe, expect, it } from "vitest";
import { withNote } from "./note";

describe("withNote", () => {
  it("rewrites one note and leaves the rest of the page as it was", () => {
    const page = {
      widgets: [
        { id: "a", type: "note", config: { text: "old", display: "rows" } },
        { id: "b", type: "note", config: { text: "other" } },
        { id: "c", type: "toWatch" },
      ],
    };

    expect(withNote(page, "a", "new")).toEqual({
      widgets: [
        { id: "a", type: "note", config: { text: "new", display: "rows" } },
        page.widgets[1],
        page.widgets[2],
      ],
    });
  });
});
