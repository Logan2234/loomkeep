import type {
  SubscriptionsBilanDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import BilanToggleHarness from "#lib/test/BilanToggleHarness.svelte";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import {
  formatHours,
  formatPercent,
  formatRegion,
  joinMeta,
} from "#lib/ui/format.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import SubscriptionsBilan from "./SubscriptionsBilan.svelte";
import { formatMoney } from "./subscription-money.js";

const NETFLIX = 8;
const DISNEY = 337;
const PRIME = 9;

function bilan(
  netflixPrice: SubscriptionsBilanDto["services"][number]["price"],
) {
  return {
    region: "FR",
    services: [
      {
        providerId: NETFLIX,
        pileTitles: 14,
        pileMinutes: 3600,
        minutesLast30Days: 22 * 60,
        lastWatchedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
        price: netflixPrice,
      },
      {
        providerId: DISNEY,
        pileTitles: 3,
        pileMinutes: 1140,
        minutesLast30Days: 0,
        lastWatchedAt: new Date(Date.now() - 97 * 86_400_000).toISOString(),
        price: { amountMinor: 999, currency: "EUR" },
      },
    ],
    others: [
      { providerId: 1796, pileTitles: 15 },
      { providerId: PRIME, pileTitles: 6 },
    ],
    pendingTitles: 0,
  } satisfies SubscriptionsBilanDto;
}

function stubCatalog() {
  server.use(
    http.get(apiUrl("/ee/status"), () => HttpResponse.json({ active: true })),
    http.get(apiUrl("/media/watch-providers"), () =>
      HttpResponse.json({
        region: "FR",
        regions: ["FR"],
        providers: [
          { id: NETFLIX, name: "Netflix", logoUrl: null },
          { id: DISNEY, name: "Disney Plus", logoUrl: null },
          { id: PRIME, name: "Prime Video", logoUrl: null },
        ],
      }),
    ),
  );
}

describe("SubscriptionsBilan", () => {
  beforeEach(() => {
    auth.user = {
      watchRegion: "FR",
      watchProviderIds: [NETFLIX, DISNEY],
    } as unknown as UserDto;
  });
  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
  });

  it("tells what each service costs an hour, and which ones lie idle", async () => {
    stubCatalog();
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), () =>
        HttpResponse.json(bilan({ amountMinor: 1349, currency: "EUR" })),
      ),
    );
    renderWithQuery(SubscriptionsBilan, {});

    const locale = getLocale();
    expect(
      await screen.findByText(formatMoney(1349 + 999, "EUR", locale)),
    ).toBeTruthy();
    expect(
      screen.getByText(
        joinMeta(
          m.settings_streaming_bilan_hours({ hours: formatHours(22 * 60) }),
          m.settings_streaming_bilan_per_hour({
            price: formatMoney(61, "EUR", locale),
          }),
        ),
      ),
    ).toBeTruthy();

    const [watched, asleep, others] = screen.getAllByRole("list");
    expect(within(watched).getByText("Netflix")).toBeTruthy();
    expect(
      screen.getByText(m.settings_streaming_bilan_reconsider()),
    ).toBeTruthy();
    expect(within(asleep).getByText("Disney Plus")).toBeTruthy();

    expect(within(others).getByText("Prime Video")).toBeTruthy();
    expect(
      within(others).getByText(
        m.settings_streaming_bilan_other_titles({ count: 6 }),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/#1796/)).toBeNull();
  });

  it("saves the monthly price typed in, in the country's currency", async () => {
    stubCatalog();
    let saved: unknown = null;
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), () =>
        HttpResponse.json(bilan(null)),
      ),
      http.put(
        apiUrl(`/users/me/subscriptions/${NETFLIX}/price`),
        async ({ request }) => {
          saved = await request.json();
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(SubscriptionsBilan, {});

    const label = m.settings_streaming_bilan_price_label({
      service: "Netflix",
    });
    await user.click(await screen.findByRole("button", { name: label }));
    await user.type(screen.getByRole("textbox", { name: label }), "13,49");
    await user.click(screen.getByRole("button", { name: m.common_save() }));

    await waitFor(() =>
      expect(saved).toEqual({ amountMinor: 1349, currency: "EUR" }),
    );
  });

  it("drops a service unpicked from the grid once the change is saved", async () => {
    stubCatalog();
    let mine = [NETFLIX, DISNEY];
    server.use(
      // The bilan reads the saved services first and answers later, as the
      // real one does: a save landing meanwhile must still be seen.
      http.get(apiUrl("/users/me/subscriptions"), async () => {
        const saved = [...mine];
        await delay(100);
        const full = bilan(null);
        return HttpResponse.json({
          ...full,
          services: full.services.filter((s) => saved.includes(s.providerId)),
        });
      }),
      http.patch(apiUrl("/users/me"), async ({ request }) => {
        const body = (await request.json()) as { watchProviderIds: number[] };
        mine = body.watchProviderIds;
        return HttpResponse.json({ ...auth.user, watchProviderIds: mine });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(BilanToggleHarness, { providerId: DISNEY });

    await screen.findByText("Disney Plus");
    await user.click(screen.getByRole("button", { name: "Toggle" }));

    await waitFor(() => expect(screen.queryByText("Disney Plus")).toBeNull());
    expect(screen.getByText("Netflix")).toBeTruthy();
  });

  it("adds a service picked from the grid once the change is saved", async () => {
    stubCatalog();
    auth.user = {
      watchRegion: "FR",
      watchProviderIds: [NETFLIX],
    } as unknown as UserDto;
    let mine = [NETFLIX];
    const prime = {
      providerId: PRIME,
      pileTitles: 6,
      pileMinutes: 600,
      minutesLast30Days: 120,
      lastWatchedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      price: null,
    };
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), async () => {
        const saved = [...mine];
        await delay(100);
        const full = bilan(null);
        return HttpResponse.json({
          ...full,
          services: [...full.services, prime].filter((s) =>
            saved.includes(s.providerId),
          ),
          others: saved.includes(PRIME)
            ? []
            : [{ providerId: PRIME, pileTitles: 6 }],
        });
      }),
      http.patch(apiUrl("/users/me"), async ({ request }) => {
        const body = (await request.json()) as { watchProviderIds: number[] };
        mine = body.watchProviderIds;
        return HttpResponse.json({ ...auth.user, watchProviderIds: mine });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(BilanToggleHarness, { providerId: PRIME });

    await screen.findByText("Netflix");
    await user.click(screen.getByRole("button", { name: "Toggle" }));

    await waitFor(() => {
      const [watched] = screen.getAllByRole("list");
      expect(within(watched).getByText("Prime Video")).toBeTruthy();
    });
  });

  it("leaves out services the region doesn't offer, and says how many", async () => {
    stubCatalog();
    const full = bilan(null);
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), () =>
        HttpResponse.json({
          ...full,
          services: [...full.services, { ...full.services[1], providerId: 7 }],
        }),
      ),
    );
    renderWithQuery(SubscriptionsBilan, {});

    expect(
      await screen.findByText(
        m.settings_streaming_bilan_elsewhere({
          count: 1,
          region: formatRegion("FR"),
        }),
      ),
    ).toBeTruthy();
    expect(screen.queryByText("#7")).toBeNull();
  });

  it("names a service's share of the total when its part of the bar is hovered", async () => {
    stubCatalog();
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), () =>
        HttpResponse.json(bilan({ amountMinor: 1001, currency: "EUR" })),
      ),
    );
    const user = userEvent.setup();
    const { container } = renderWithQuery(SubscriptionsBilan, {});

    await screen.findByText("Netflix");
    // The bar is decoration for screen readers (the rows carry the figures),
    // so its parts have no role to find them by.
    const [netflixPart] = container.querySelectorAll(
      '[aria-hidden="true"] > [role="presentation"]',
    );
    await user.hover(netflixPart);

    const locale = getLocale();
    expect(
      screen.getByText(
        joinMeta(
          "Netflix",
          formatMoney(1001, "EUR", locale),
          formatPercent(50, { maximumFractionDigits: 0 }, locale),
        ),
      ),
    ).toBeTruthy();
  });

  it("sets the figures apart and leaves out what repeats, in the new interface", async () => {
    applyUiVersion(true);
    stubCatalog();
    server.use(
      http.get(apiUrl("/users/me/subscriptions"), () =>
        HttpResponse.json(bilan({ amountMinor: 1349, currency: "EUR" })),
      ),
    );
    renderWithQuery(SubscriptionsBilan, {});
    const money = (amount: number) => formatMoney(amount, "EUR", getLocale());

    // Every service's hours, a third figure beside the total and its hour.
    await screen.findByText(m.settings_streaming_bilan_watched_label());
    expect(screen.getByText(formatHours(22 * 60))).toBeTruthy();
    expect(screen.getByText(money(1349 + 999))).toBeTruthy();
    // The rows no longer say "a month": the total does.
    expect(screen.getByText(money(1349))).toBeTruthy();
    expect(
      screen.getByText(
        m.settings_streaming_bilan_hours_cost({
          hours: formatHours(22 * 60),
          price: money(61),
        }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(m.settings_streaming_bilan_reconsider_sentence()),
    ).toBeTruthy();
  });
});
