import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { load } from "./+page";
import LandingPage from "./+page.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const loadPage = async (uiV2: boolean) => {
  const loaded = await load({ data: { uiV2 } } as Parameters<typeof load>[0]);
  return loaded as { LandingV2: null };
};

describe("landing version", () => {
  it("shows the current page to everyone off the flag", async () => {
    renderWithQuery(LandingPage, { data: await loadPage(false) });

    expect(screen.getByText(m.landing_programme_title())).toBeTruthy();
    expect(screen.queryByText(m.landing_demo_title())).toBeNull();
  });

  it("shows the V2 to a device that saw it", async () => {
    renderWithQuery(LandingPage, { data: await loadPage(true) });

    expect(screen.getByText(m.landing_demo_title())).toBeTruthy();
    expect(screen.queryByText(m.landing_programme_title())).toBeNull();
  });
});

describe("landing of a private instance", () => {
  const data = { LandingV2: null };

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
    renderWithQuery(LandingPage, { data });

    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith("/login", { replace: true }),
    );
    await expect(goto.mock.results[0].value).resolves.toBeUndefined();
  });

  it("leaves a member on the page", async () => {
    auth.user = { id: "u1" } as UserDto;
    renderWithQuery(LandingPage, { data });

    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });

  it("keeps visitors unless the instance asks otherwise", async () => {
    appConfig.redirectVisitorsEnabled = false;
    renderWithQuery(LandingPage, { data });

    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });
});
