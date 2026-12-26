import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const user = (emailVerified: boolean) =>
  ({
    username: "lea",
    email: "lea@example.com",
    emailVerified,
    enabledDomains: ["MEDIA"],
    notifyEmail: "DAILY",
    locale: "en",
  }) as unknown as UserDto;

beforeEach(() => {
  visit("/app/settings");
  server.use(
    http.get(apiUrl("/users/me/mfa"), () =>
      HttpResponse.json({
        totpEnabled: true,
        emailEnabled: false,
        passwordlessEnabled: false,
        webauthnCredentials: [],
        recoveryCodesRemaining: 8,
      }),
    ),
    http.get(apiUrl("/auth/sessions"), () => HttpResponse.json([])),
    http.get(apiUrl("/import/last-run"), () =>
      HttpResponse.json({ run: null }),
    ),
  );
});

afterEach(() => {
  auth.user = null;
});

const section = (name: string) =>
  screen.findByRole("link", { name: (link) => link.startsWith(name) });

it("says the account's state under each section", async () => {
  auth.user = user(true);
  renderWithQuery(Page, {});

  expect((await section(m.settings_nav_identifiers())).textContent).toContain(
    "lea@example.com",
  );
  expect(
    await screen.findByText(
      `${m.settings_health_mfa_on()} · ${m.settings_health_recovery_many({ count: 8 })}`,
    ),
  ).toBeTruthy();
  // Nothing above the list says it twice.
  expect(screen.queryByText(m.settings_email_verified())).toBe(null);
});

it("warns of an unverified address where it is fixed", async () => {
  auth.user = user(false);
  renderWithQuery(Page, {});

  expect((await section(m.settings_nav_identifiers())).textContent).toContain(
    m.settings_email_not_verified(),
  );
});
