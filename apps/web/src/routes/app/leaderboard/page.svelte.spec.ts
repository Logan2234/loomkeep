import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { levelForXp } from "@loomkeep/shared/rules";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import LeaderboardPage from "./+page.svelte";

const TOTAL = 5000;
const entry = (name: string, rank: number, xp: number) => ({
  id: name,
  username: name.toLowerCase(),
  displayName: name,
  avatarUrl: null,
  xp,
  totalXp: TOTAL,
  rank,
  isViewer: name === "Logan",
});

beforeEach(() => {
  appConfig.socialEnabled = true;
  appConfig.gamificationEnabled = true;
  server.use(
    http.get(apiUrl("/leaderboard"), () =>
      HttpResponse.json({
        entries: [
          entry("Emma", 1, 400),
          entry("Hugo", 2, 300),
          entry("Alice", 3, 200),
          entry("Logan", 4, 150),
        ],
        viewerOutsideTop: null,
      }),
    ),
  );
});
afterEach(() => {
  applyUiVersion(false);
  appConfig.socialEnabled = false;
  appConfig.gamificationEnabled = false;
});

describe.each([
  ["V1", false],
  ["V2", true],
])("the leaderboard, %s", (_, v2) => {
  it("gives the account's level, not the period's", async () => {
    applyUiVersion(v2);
    renderWithQuery(LeaderboardPage, {});

    const row = await screen.findByRole("link", { name: /Logan/ });
    expect(row.textContent).toContain(String(levelForXp(TOTAL)));
    expect(levelForXp(TOTAL)).not.toBe(levelForXp(150));
  });
});

it("puts three on the podium and tells the viewer how far the next is", async () => {
  applyUiVersion(true);
  renderWithQuery(LeaderboardPage, {});

  await screen.findByRole("link", { name: /Logan/ });
  const [podium, rows] = screen.getAllByRole("list");
  expect(podium.querySelectorAll("li")).toHaveLength(3);
  expect(rows.querySelectorAll("li")).toHaveLength(1);
  expect(
    screen.getByText(
      m.gamification_standing_behind({ xp: "50", name: "Alice" }),
    ),
  ).toBeTruthy();
});
