import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ExternalRatingChips from "./ExternalRatingChips.svelte";
describe("ExternalRatingChips", () => {
  it("keeps scores with external sources as safe links and other scores as plain text", () => {
    render(ExternalRatingChips, {
      ratings: [
        { source: "IMDb", score: "8.1", url: "https://imdb.com/title/tt123" },
        { source: "Unknown", score: "7" },
      ],
    });
    const link = screen.getByRole("link", { name: "IMDb 8.1" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Unknown").closest("a")).toBeNull();
  });
});
