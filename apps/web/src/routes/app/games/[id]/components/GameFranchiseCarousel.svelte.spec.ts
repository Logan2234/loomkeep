import type {
  GameFranchiseDto,
  GameSummaryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import GameFranchiseCarousel from "./GameFranchiseCarousel.svelte";

const game = (sourceId: string, title: string): GameSummaryDto => ({
  source: "IGDB",
  sourceId,
  title,
  year: 2014,
  coverUrl: null,
  isAdult: false,
});

const franchise = (
  id: string,
  name: string,
  games: GameSummaryDto[],
): GameFranchiseDto => ({ source: "igdb", id, name, games });

const ZELDA = franchise("596", "The Legend of Zelda", [
  game("7346", "Breath of the Wild"),
]);
const MUSOU = franchise("2775", "Musou", [game("1", "Dynasty Warriors 8")]);

describe("GameFranchiseCarousel", () => {
  it("shows one franchise at a time and switches it from the title's menu", async () => {
    const user = userEvent.setup();
    render(GameFranchiseCarousel, {
      title: "Hyrule Warriors",
      franchises: [ZELDA, MUSOU],
      hiddenIds: new Set<string>(),
    });

    expect(
      screen.getByRole("link", { name: /Breath of the Wild/ }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: /Dynasty Warriors 8/ }),
    ).toBeNull();

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "Musou" }));

    expect(
      screen.getByRole("link", { name: /Dynasty Warriors 8/ }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: new RegExp(m.game_franchise_see_all()) })
        .getAttribute("href"),
    ).toBe("/app/franchises/igdb/2775");
  });

  it("names a lone franchise without a menu, and skips one with nothing else to show", () => {
    render(GameFranchiseCarousel, {
      title: "Hyrule Warriors",
      franchises: [ZELDA, MUSOU],
      hiddenIds: new Set(["1"]),
    });

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(
      screen.getByRole("heading", {
        name: `${m.game_franchise_in()} The Legend of Zelda`,
      }),
    ).toBeTruthy();
  });
});
