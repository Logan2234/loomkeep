import { SearchSelection } from "#lib/search/search-selection.svelte.js";
import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import WorkTile from "./WorkTile.svelte";

/** What its cover's light and zoom answer to. */
const answers = (container: HTMLElement) =>
  container.querySelector("[data-search-work]")!.classList.contains("group");

function renderTile(tracked: boolean, selecting: boolean) {
  const selection = new SearchSelection();
  if (selecting) selection.start();
  return render(WorkTile, {
    href: "/app/games/1",
    title: "Hades",
    coverUrl: null,
    status: tracked ? { domain: "GAMES" as const, status: "TO_PLAY" } : null,
    selection,
  }).container;
}

describe("WorkTile", () => {
  it("answers the pointer, but for what can't be chosen", () => {
    expect(answers(renderTile(true, false))).toBe(true);
    expect(answers(renderTile(false, true))).toBe(true);
    expect(answers(renderTile(true, true))).toBe(false);
  });
});
