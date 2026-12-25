import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import { delay, http, HttpResponse } from "msw";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SALLES_V2 } from "./landing-content";
import { LANDING_LIBRARY } from "./landing-mock-data";
import LandingV2 from "./LandingV2.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const button = (name: string) => screen.getByRole("button", { name });
const section = (name: string) => within(screen.getByRole("region", { name }));

afterEach(() => {
  instance.hosted = true;
  auth.user = null;
  appConfig.instanceName = "";
  appConfig.welcomeMessage = "";
});

describe("landing V2 wall", () => {
  const trending =
    "https://images.igdb.com/igdb/image/upload/t_cover_big/x.jpg";
  beforeEach(() => {
    bootstrap.ready = true;
  });
  afterEach(() => {
    bootstrap.ready = false;
  });

  const sources = (container: HTMLElement) =>
    [...container.querySelectorAll("img")].map((img) => img.src);

  it("wears the covers trending on the sign-in wall", async () => {
    server.use(
      http.get(apiUrl("/showcase"), () =>
        HttpResponse.json({ posters: [trending] }),
      ),
    );
    const { container } = renderWithQuery(LandingV2, {});

    await waitFor(() => expect(sources(container)).toContain(trending));
  });

  it("doesn't lose them to the query cache emptied for a visitor", async () => {
    bootstrap.ready = false;
    server.use(
      http.get(apiUrl("/showcase"), async () => {
        await delay(50);
        return HttpResponse.json({ posters: [trending] });
      }),
    );
    const { client, container } = renderWithQuery(LandingV2, {});
    await tick();
    client.clear();
    bootstrap.ready = true;

    await waitFor(() => expect(sources(container)).toContain(trending));
  });

  it("falls back to its own covers when the API can't answer", async () => {
    server.use(
      http.get(
        apiUrl("/showcase"),
        () => new HttpResponse(null, { status: 503 }),
      ),
    );
    const { container } = renderWithQuery(LandingV2, {});

    await waitFor(() =>
      expect(sources(container).length).toBeGreaterThan(LANDING_LIBRARY.length),
    );
  });
});

describe("landing V2 demo", () => {
  it("moves the work, the level and the streak on at each press", async () => {
    renderWithQuery(LandingV2, {});
    const demo = section(m.landing_demo_title());
    expect(demo.getByText(m.landing_demo_streak({ days: 12 }))).toBeTruthy();

    for (let episode = 5; episode <= 9; episode++) {
      await fireEvent.click(button(m.landing_demo_episode_action({ episode })));
    }

    expect(
      demo.getByText(
        m.landing_demo_episode_progress({ season: 2, count: 9, total: 10 }),
      ),
    ).toBeTruthy();
    // Five episodes at 10 XP: exactly what was missing.
    expect(demo.getByText(m.landing_demo_level({ level: 8 }))).toBeTruthy();
    expect(demo.getByText(m.landing_demo_streak({ days: 13 }))).toBeTruthy();
  });

  it("goes on to the next work once one is finished", async () => {
    renderWithQuery(LandingV2, {});

    await fireEvent.click(button("BRAT"));
    await fireEvent.click(button(m.landing_demo_album_action()));
    await fireEvent.click(button(m.landing_demo_next({ title: "Severance" })));

    expect(button("Severance").getAttribute("aria-pressed")).toBe("true");
    expect(button("BRAT").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("landing V2 domains", () => {
  it("counts the apps needed for what is picked", async () => {
    renderWithQuery(LandingV2, {});
    expect(
      screen.getByText(m.landing_v2_verdict_many({ count: 4 })),
    ).toBeTruthy();

    for (const { label } of SALLES_V2.filter(
      (s) => s.shipped && !s.earlyAccess,
    ).slice(1)) {
      await fireEvent.click(button(label()));
    }

    expect(screen.getByText(m.landing_v2_verdict_one())).toBeTruthy();
  });

  it("never claims a planned domain is there", async () => {
    renderWithQuery(LandingV2, {});

    const row = screen
      .getByRole("rowheader", { name: m.common_loomkeep() })
      .closest("tr")!;
    const planned = SALLES_V2.filter((salle) => !salle.shipped);
    expect(
      within(row).getAllByRole("img", { name: m.landing_v2_table_planned() }),
    ).toHaveLength(planned.length);

    await fireEvent.click(button(m.landing_salle_manga_label()));
    expect(
      screen.getByText(m.landing_v2_verdict_planned({ count: 5 })),
    ).toBeTruthy();
  });
});

describe("landing V2 early access", () => {
  it("says podcasts are there, but never counts them as covered", async () => {
    renderWithQuery(LandingV2, {});

    const row = screen
      .getByRole("rowheader", { name: m.common_loomkeep() })
      .closest("tr")!;
    expect(
      within(row).getAllByRole("img", { name: m.common_early_access() }),
    ).toHaveLength(1);

    const podcasts = button(m.common_Podcasts());
    expect(podcasts.getAttribute("aria-pressed")).toBe("false");
    await fireEvent.click(podcasts);
    expect(
      screen.getByText(m.landing_v2_verdict_planned({ count: 5 })),
    ).toBeTruthy();

    for (const { label } of SALLES_V2.filter(
      (s) => s.shipped && !s.earlyAccess,
    )) {
      await fireEvent.click(button(label()));
    }

    expect(screen.getByText(m.landing_v2_verdict_early_one())).toBeTruthy();
  });
});

describe("landing V2 questions", () => {
  it("opens one answer at a time", async () => {
    renderWithQuery(LandingV2, {});

    await fireEvent.click(button(m.landing_faq_q_free()));
    expect(screen.getByText(m.landing_faq_a_free())).toBeTruthy();

    await fireEvent.click(button(m.landing_faq_q_server()));
    expect(screen.getByText(m.landing_faq_a_server())).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByText(m.landing_faq_a_free())).toBeNull(),
    );
  });
});

describe("landing V2 for a member", () => {
  it("opens the app instead of offering an account", () => {
    auth.user = { id: "u1" } as UserDto;
    renderWithQuery(LandingV2, {});

    expect(
      screen.getAllByRole("link", { name: m.landing_open_app() }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole("link", { name: m.landing_comparator_cta() }),
    ).toBeNull();
    expect(screen.queryByText(m.landing_v2_hero_reassurance())).toBeNull();
  });
});

describe("landing V2 of a self-hosted instance", () => {
  it("presents the app under its own name, without the site's sections", () => {
    instance.hosted = false;
    appConfig.instanceName = "Chez Camille";
    appConfig.welcomeMessage = "Réservé à la famille.";
    renderWithQuery(LandingV2, {});

    expect(
      within(screen.getByRole("banner")).getByText("Chez Camille"),
    ).toBeTruthy();
    expect(screen.getByText("Réservé à la famille.")).toBeTruthy();
    expect(screen.getByText(m.landing_v2_domains_title())).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(m.landing_v2_open_title())).toBeNull();
    expect(screen.queryByText(m.landing_v2_faq_title())).toBeNull();
    expect(screen.queryByText(m.landing_v2_final_title())).toBeNull();
  });
});
