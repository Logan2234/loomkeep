import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@loomkeep/shared/contracts";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "./+page.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

describe("landing poster wall", () => {
  // Decoration behind the title: dragging a poster out of it, or selecting
  // it, broke the illusion of a backdrop.
  it("can't be dragged out", () => {
    const { container } = renderWithQuery(LandingPage, {});

    const posters = container.querySelectorAll(
      "section [aria-hidden='true'] img",
    );
    expect(posters.length).toBeGreaterThan(0);

    for (const poster of posters) {
      expect(poster.getAttribute("draggable")).toBe("false");
    }
  });
});

describe("landing hero call to action", () => {
  // Lifting the risk right next to the button: "free" was only hinted at by
  // the kicker's "entrée libre" pun.
  it("says it's free, ad-free and fully exportable under the button", () => {
    renderWithQuery(LandingPage, {});

    const hero = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(
      within(hero).getByRole("link", { name: m.landing_comparator_cta() }),
    ).toBeTruthy();
    expect(within(hero).getByText(m.landing_hero_reassurance())).toBeTruthy();
  });

  it("drops the reassurance for a signed-in visitor, who just opens the app", () => {
    auth.user = { id: "u1" } as UserDto;

    try {
      renderWithQuery(LandingPage, {});

      const hero = screen.getByRole("heading", { level: 1 }).parentElement!;
      expect(
        within(hero).getByRole("link", { name: m.landing_open_app() }),
      ).toBeTruthy();
      expect(within(hero).queryByText(m.landing_hero_reassurance())).toBeNull();
    } finally {
      auth.user = null;
    }
  });
});

describe("landing of an instance with its own name", () => {
  afterEach(() => {
    appConfig.instanceName = "";
    appConfig.welcomeMessage = "";
  });

  it("shows the name in the header and the welcome message", () => {
    instance.hosted = false;
    appConfig.instanceName = "Chez Camille";
    appConfig.welcomeMessage = "Réservé à la famille.";

    try {
      renderWithQuery(LandingPage, {});

      const header = screen.getByRole("banner");
      expect(within(header).getByText("Chez Camille")).toBeTruthy();
      expect(screen.getByText("Réservé à la famille.")).toBeTruthy();
    } finally {
      instance.hosted = true;
    }
  });
});

describe("landing of a private instance", () => {
  beforeEach(() => {
    visit("/");
    instance.hosted = false;
    bootstrap.ready = true;
    appConfig.redirectVisitorsEnabled = true;
  });

  afterEach(() => {
    instance.hosted = true;
    bootstrap.ready = false;
    appConfig.redirectVisitorsEnabled = false;
    auth.user = null;
  });

  it("sends a visitor to sign-in, out of the history", async () => {
    renderWithQuery(LandingPage, {});

    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith("/login", { replace: true }),
    );
    await expect(goto.mock.results[0].value).resolves.toBeUndefined();
  });

  it("leaves a member on the page", async () => {
    auth.user = { id: "u1" } as UserDto;
    renderWithQuery(LandingPage, {});

    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });

  it("keeps visitors unless the instance asks otherwise", async () => {
    appConfig.redirectVisitorsEnabled = false;
    renderWithQuery(LandingPage, {});

    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });
});

describe("landing questions", () => {
  const question = (name: string) => screen.getByRole("button", { name });

  it("opens one answer at a time, the first one to start with", async () => {
    renderWithQuery(LandingPage, {});

    expect(question(m.landing_faq_q_solo()).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByText(m.landing_faq_a_solo())).toBeTruthy();

    await fireEvent.click(question(m.landing_faq_q_delete()));

    expect(question(m.landing_faq_q_solo()).getAttribute("aria-expanded")).toBe(
      "false",
    );
    await waitFor(() =>
      expect(screen.queryByText(m.landing_faq_a_solo())).toBeNull(),
    );
    // The grace period comes from the API's own constant, not a copy of it.
    expect(
      screen.getByText(
        m.landing_faq_a_delete({ days: ACCOUNT_DELETION_GRACE_DAYS }),
      ),
    ).toBeTruthy();
  });
});

describe("landing hero title", () => {
  // The shared setup turns reduced motion on, which stops the rotation.
  beforeEach(() => {
    document.documentElement.classList.remove("a11y-reduce-motion");
    vi.useFakeTimers();
  });
  afterEach(() => {
    document.documentElement.classList.add("a11y-reduce-motion");
    vi.useRealTimers();
  });

  const heading = () => screen.getByRole("heading", { level: 1 });
  const shownVerb = () => heading().querySelector('[aria-hidden="true"]');

  it("gives screen readers every verb, not the rotating one", () => {
    renderWithQuery(LandingPage, {});

    expect(heading().textContent).toContain(m.landing_verb_all());
    expect(shownVerb()?.textContent?.trim()).toBe(m.landing_verb_watched());
  });

  // WCAG 2.2.2: text that keeps moving needs a way to stop it.
  it("holds the current verb while the title is hovered", async () => {
    renderWithQuery(LandingPage, {});

    await fireEvent.pointerEnter(heading());
    await vi.advanceTimersByTimeAsync(5000);
    expect(shownVerb()?.textContent?.trim()).toBe(m.landing_verb_watched());

    await fireEvent.pointerLeave(heading());
    await vi.advanceTimersByTimeAsync(2200);
    expect(shownVerb()?.textContent?.trim()).toBe(m.landing_verb_played());
  });
});

describe("landing page of a self-hosted instance", () => {
  afterEach(() => {
    instance.hosted = true;
  });

  it("presents the app without the comparator or the questions", () => {
    instance.hosted = false;
    renderWithQuery(LandingPage, {});

    expect(screen.getByText(m.landing_programme_body_self_host())).toBeTruthy();
    expect(screen.getByText(m.landing_import_title())).toBeTruthy();
    expect(screen.getByText(m.landing_mobile_title())).toBeTruthy();
    expect(screen.queryByText(m.landing_comparator_question())).toBeNull();
    expect(screen.queryByText(m.landing_faq_title())).toBeNull();
    expect(screen.queryByText(m.landing_name_title())).toBeNull();
    expect(screen.queryByText(m.landing_final_body())).toBeNull();
  });
});
