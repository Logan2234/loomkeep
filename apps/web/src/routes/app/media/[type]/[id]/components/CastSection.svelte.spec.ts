import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import CastSection from "./CastSection.svelte";

describe("CastSection", () => {
  it("links a TMDB cast member straight to their page", () => {
    renderWithQuery(CastSection, {
      source: "tmdb",
      cast: [
        {
          id: "505710",
          name: "Zendaya",
          role: "Chani",
          photoUrl: null,
        },
      ],
    });

    expect(
      screen.getByRole("link", { name: /Zendaya/ }).getAttribute("href"),
    ).toBe("/app/people/tmdb/505710");
  });
});
