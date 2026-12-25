import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import NewsletterPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const send = (id: string, title: string, failedCount = 0) => ({
  id,
  title,
  quackbackChangelogId: `c-${id}`,
  sentAt: "2026-12-04T09:00:00.000Z",
  recipientCount: 100,
  failedCount,
  interrupted: false,
});

beforeEach(() => {
  applyUiVersion(true);
  visit("/app/admin/newsletter");
  auth.user = { id: "admin", role: "ADMIN" } as UserDto;
  server.use(
    http.get(apiUrl("/admin/newsletter"), () =>
      HttpResponse.json([send("1", "Session timer"), send("2", "Lists", 2)]),
    ),
    http.get(apiUrl("/admin/stats/accounts"), () =>
      HttpResponse.json({ health: { withNewsletter: 12 } }),
    ),
  );
});
afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

it("sums the sends up, and finds one by its title", async () => {
  renderWithQuery(NewsletterPage, {});

  expect(
    await screen.findByText(m.admin_newsletter_figure_total({ count: "200" })),
  ).toBeTruthy();
  const subscribers = await screen.findByRole("link", {
    name: new RegExp(m.admin_newsletter_figure_subscribers()),
  });
  expect(subscribers.textContent).toContain("12");
  expect(
    screen.getAllByText(m.admin_newsletter_failed_count({ count: 2 })).length,
  ).toBeGreaterThan(0);

  await userEvent.type(screen.getByRole("searchbox"), "lists");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /Session timer/ })).toBeNull(),
  );
  expect(screen.getByRole("button", { name: /Lists/ })).toBeTruthy();
});
