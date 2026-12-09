import { describe, expect, it } from "vitest";
import { canFinish, splitAddons } from "./game-addons";

const addon = (id: string, kind: "EXPANSION" | "DLC" | "PACK") => ({
  id,
  kind,
});

describe("splitAddons", () => {
  it("shows a short list whole", () => {
    const addons = [addon("1", "DLC"), addon("2", "PACK")];
    expect(splitAddons(addons)).toEqual({ shown: addons, folded: [] });
  });

  it("keeps a long list's expansions in view and folds the rest", () => {
    const addons = [
      addon("hos", "EXPANSION"),
      addon("baw", "EXPANSION"),
      ...["a", "b", "c", "d", "e"].map((id) => addon(id, "DLC")),
    ];
    const { shown, folded } = splitAddons(addons);
    expect(shown.map((a) => a.id)).toEqual(["hos", "baw"]);
    expect(folded.map((a) => a.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("shows the first few of a long list without expansions", () => {
    const addons = ["a", "b", "c", "d", "e", "f", "g"].map((id) =>
      addon(id, "PACK"),
    );
    const { shown, folded } = splitAddons(addons);
    expect(shown).toHaveLength(5);
    expect(folded.map((a) => a.id)).toEqual(["f", "g"]);
  });
});

describe("canFinish", () => {
  it("finishes expansions and DLCs, never a pack", () => {
    expect(canFinish("EXPANSION")).toBe(true);
    expect(canFinish("DLC")).toBe(true);
    expect(canFinish("PACK")).toBe(false);
  });
});
