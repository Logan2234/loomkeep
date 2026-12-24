import { render, screen } from "@testing-library/svelte";
import { expect, it } from "vitest";
import StageSkeleton from "./StageSkeleton.svelte";

it("lets one go back before the page is loaded", () => {
  render(StageSkeleton, { backHref: "/app/games", backLabel: "Games" });

  expect(screen.getByRole("link", { name: "Games" }).getAttribute("href")).toBe(
    "/app/games",
  );
});
