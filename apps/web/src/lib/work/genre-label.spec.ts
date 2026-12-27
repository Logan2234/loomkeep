import { overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { genreLabel, genreRanking } from "./genre-label.js";

describe("genres in French", () => {
  beforeEach(() => overwriteGetLocale(() => "fr"));
  afterEach(() => overwriteGetLocale(() => "en"));

  it("names the genres the sources give in English", () => {
    expect(genreLabel("Drama")).toBe("Drame");
    expect(genreLabel("Action & Adventure")).toBe("Action & Aventure");
    expect(genreLabel("Role-playing (RPG)")).toBe("Jeu de rôle");
  });

  it("leaves a genre it doesn't know as it is", () => {
    expect(genreLabel("Crime")).toBe("Crime");
  });

  it("counts a genre stored in two languages once", () => {
    expect(
      genreRanking([
        { genre: "Crime", count: 4 },
        { genre: "Drama", count: 3 },
        { genre: "Drame", count: 2 },
      ]),
    ).toEqual([
      { label: "Drame", value: 5 },
      { label: "Crime", value: 4 },
    ]);
  });
});
