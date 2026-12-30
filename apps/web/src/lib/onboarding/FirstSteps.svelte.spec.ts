import type { OnboardingChecklistDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ONBOARDING_STEP_KEYS } from "@loomkeep/shared/contracts";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import FirstSteps from "./FirstSteps.svelte";

vi.mock("$app/navigation", () => ({ afterNavigate: () => {} }));

const step = (key: string, done = false, skipped = false) => ({
  key,
  done,
  skipped,
});

function stub({
  tracked = 3,
  games = 0,
  steps = true,
  only,
}: { tracked?: number; games?: number; steps?: boolean; only?: string } = {}) {
  const skipped: string[] = [];
  server.use(
    http.get(apiUrl("/library/domain-counts"), () =>
      HttpResponse.json({ MEDIA: tracked, GAMES: games, BOOKS: 0, MUSIC: 0 }),
    ),
    http.get(apiUrl("/starter/:domain"), () =>
      HttpResponse.json({ cards: [], lotsFinished: 0 }),
    ),
    http.get(apiUrl("/gamification/onboarding"), () =>
      HttpResponse.json({
        steps: only
          ? [step(only)]
          : steps
            ? [
                step("add_title", true),
                step("complete_profile", false, skipped.length > 0),
                step("create_list"),
              ]
            : [],
        allDone: !steps,
      } as OnboardingChecklistDto),
    ),
    http.post(apiUrl("/gamification/onboarding/:key/skip"), ({ params }) => {
      skipped.push(params.key as string);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { skipped };
}

const start = () =>
  screen.findByRole("link", {
    name: m.onboarding_start(),
  }) as Promise<HTMLAnchorElement>;

describe("FirstSteps", () => {
  afterEach(() => localStorage.clear());

  it("offers the deck first, then the next step once it is put off", async () => {
    stub();
    renderWithQuery(FirstSteps, {});

    expect((await start()).getAttribute("href")).toBe("/app/starter");
    await userEvent.click(
      screen.getByRole("button", { name: m.common_later() }),
    );
    expect((await start()).getAttribute("href")).toBe("/app/profile");

    // Put off, not lost: it waits among the other steps.
    await userEvent.click(
      screen.getByRole("button", { name: m.first_steps_all() }),
    );
    expect(
      screen
        .getByRole("link", { name: m.first_steps_fill() })
        .getAttribute("href"),
    ).toBe("/app/starter");
  });

  it("goes straight to the steps of a filled library, and skips one", async () => {
    const { skipped } = stub({ tracked: 40 });
    renderWithQuery(FirstSteps, {});

    await userEvent.click(
      await screen.findByRole("button", { name: m.common_skip() }),
    );
    expect(skipped).toEqual(["complete_profile"]);
    expect(
      await screen.findByText(m.gamification_onboarding_step_create_list()),
    ).toBeTruthy();
  });

  // Home is where the steps show: a link to it did nothing.
  it.each(ONBOARDING_STEP_KEYS)(
    "%s leads away from the home page",
    async (key) => {
      stub({ tracked: 40, only: key });
      renderWithQuery(FirstSteps, {});

      expect((await start()).getAttribute("href")).toMatch(/^\/app\/.+/);
    },
  );

  it("opens the fullest library to rate a work, or search without any", async () => {
    stub({ tracked: 3, games: 30, only: "rate" });
    const { unmount } = renderWithQuery(FirstSteps, {});
    expect((await start()).getAttribute("href")).toBe("/app/games");
    unmount();

    stub({ tracked: 0, only: "rate" });
    renderWithQuery(FirstSteps, {});
    await userEvent.click(
      await screen.findByRole("button", { name: m.common_later() }),
    );
    expect((await start()).getAttribute("href")).toBe("/app/search");
  });

  it("keeps the deck without the checklist, and leaves when both are done", async () => {
    stub({ steps: false });
    const { container } = renderWithQuery(FirstSteps, {});

    await start();
    expect(screen.queryByText(m.gamification_premiere_seance_name())).toBe(
      null,
    );
    await userEvent.click(
      screen.getByRole("button", { name: m.common_later() }),
    );
    await waitFor(() => expect(container.querySelector("section")).toBe(null));
  });
});
