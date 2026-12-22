import type { UserDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it } from "vitest";
import LevelStreakWidget from "./LevelStreakWidget.svelte";

let xp = 0;

beforeEach(() => {
  xp = 10;
  auth.user = { id: "u1", username: "alice" } as UserDto;
  server.use(
    http.get(apiUrl("/gamification/me"), () => HttpResponse.json({ xp })),
    http.get(apiUrl("/users/me/profile"), () =>
      HttpResponse.json({
        activityStats: {
          visible: true,
          streakDays: 36,
          streakSecuredToday: true,
          week: [true, false, false, false, false, false, false],
        },
      }),
    ),
  );
});

const REDUCED = "a11y-reduce-motion";

afterEach(() => {
  document.documentElement.classList.add(REDUCED);
  auth.user = null;
  applyUiVersion(false);
});

const size = { width: 360, height: 208 };

it("tells the active days of the week and spells the streak out in the V2", async () => {
  applyUiVersion(true);
  renderWithQuery(LevelStreakWidget, { size });

  expect(
    await screen.findByRole("img", { name: /lundi|Monday/i }),
  ).toBeTruthy();
  expect(
    screen.getByText(m.gamification_streak_count_many({ days: 36 })),
  ).toBeTruthy();
});

it("floats up the XP earned while the home is open, not the first load", async () => {
  applyUiVersion(true);
  // The test setup reduces motion, which keeps the gain from floating.
  document.documentElement.classList.remove(REDUCED);
  const { client } = renderWithQuery(LevelStreakWidget, { size });
  await screen.findByText(m.gamification_level({ level: 1 }));
  const gain = m.gamification_xp_award({ xp: 10 });
  expect(screen.queryByText(gain)).toBeNull();

  xp = 20;
  await client.invalidateQueries({ queryKey: keys.gamification.progression() });

  expect(await screen.findByText(gain)).toBeTruthy();
});
