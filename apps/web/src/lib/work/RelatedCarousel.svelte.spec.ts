import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import RelatedCarousel from "./RelatedCarousel.svelte";

const items = [
  {
    key: "7346",
    href: "/app/games/7346",
    cover: null,
    title: "Breath of the Wild",
    kind: "GAME" as const,
    year: 2017,
    adult: false,
  },
];

describe("RelatedCarousel", () => {
  it("links to the page listing them all when given one", () => {
    render(RelatedCarousel, {
      title: "In the The Legend of Zelda franchise",
      items,
      more: {
        href: "/app/franchises/igdb/596",
        label: "See the whole franchise",
      },
    });

    expect(
      screen
        .getByRole("link", { name: /See the whole franchise/ })
        .getAttribute("href"),
    ).toBe("/app/franchises/igdb/596");
  });

  it("shows nothing without items, link or not", () => {
    const { container } = render(RelatedCarousel, {
      title: "Empty",
      items: [],
      more: { href: "/app/franchises/igdb/1", label: "See all" },
    });

    expect(container.querySelector("section")).toBeNull();
  });

  it("keeps its place with its title and a skeleton while loading", () => {
    render(RelatedCarousel, {
      title: "By the same artist",
      items: [],
      loading: true,
    });

    expect(
      screen.getByRole("heading", { name: "By the same artist" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
  });
});
