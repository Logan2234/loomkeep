import type { AchievementDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AchievementsPage from "./+page.svelte";

const entry = (over: Partial<AchievementDto>): AchievementDto => ({
  key: "marathon",
  family: "ritual",
  tierOf: null,
  tier: null,
  xpAward: 50,
  secret: false,
  unlocked: true,
  unlockedAt: "2026-10-01T00:00:00Z",
  progress: null,
  equipped: false,
  rarity: null,
  ...over,
});

const equipped = vi.fn();

beforeEach(() => {
  applyUiVersion(true);
  appConfig.gamificationEnabled = true;
  equipped.mockReset();
  server.use(
    http.get(apiUrl("/achievements"), () =>
      HttpResponse.json([
        entry({}),
        entry({
          key: "cinephile_bronze",
          family: "volume",
          tierOf: "cinephile",
          tier: "bronze",
          unlocked: false,
          unlockedAt: null,
          progress: { current: 20, target: 25 },
        }),
      ]),
    ),
    http.post(apiUrl("/achievements/:key/equip"), ({ params }) => {
      equipped(params.key);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  applyUiVersion(false);
  appConfig.gamificationEnabled = false;
});

it("opens an achievement on its goals", async () => {
  renderWithQuery(AchievementsPage, {});
  const [tile] = await screen.findAllByRole("button", {
    name: new RegExp(m.gamification_cinephile_name()),
  });
  await userEvent.click(tile);

  const dialog = await screen.findByRole("dialog");
  expect(
    within(dialog).getByText(m.gamification_cinephile_bronze_description()),
  ).toBeTruthy();
  expect(
    within(dialog).queryByRole("button", {
      name: m.gamification_equip_badge(),
    }),
  ).toBeNull();
});

it("fills a free place of the profile with an achievement earned", async () => {
  renderWithQuery(AchievementsPage, {});
  const [place] = await screen.findAllByRole("button", {
    name: m.gamification_showcase_pick(),
  });
  await userEvent.click(place);
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(
    within(dialog).getByRole("button", {
      name: new RegExp(m.gamification_marathon_name()),
    }),
  );

  await waitFor(() => expect(equipped).toHaveBeenCalledWith("marathon"));
});
