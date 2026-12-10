import type { GameFranchiseDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { defaultFranchise } from "./game-franchises";

const franchise = (id: string, name: string): GameFranchiseDto => ({
  source: "igdb",
  id,
  name,
  games: [],
});

describe("defaultFranchise", () => {
  it("opens on the franchise the game's title names, whatever IGDB's order", () => {
    const smash = [
      franchise("1", "Metroid"),
      franchise("2", "Kirby"),
      franchise("3", "Super Smash Bros."),
    ];

    expect(defaultFranchise("Super Smash Bros. Ultimate", smash)?.id).toBe("3");
  });

  it("falls back to IGDB's first when the title names none", () => {
    expect(
      defaultFranchise("Hyrule Warriors", [
        franchise("596", "The Legend of Zelda"),
        franchise("2775", "Musou"),
      ])?.id,
    ).toBe("596");
    expect(defaultFranchise("Anything", [])).toBeUndefined();
  });
});
