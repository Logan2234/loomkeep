import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const item = (id: string, title: string, referenceCount: number) => ({
  id,
  domain: "MEDIA",
  title,
  coverUrl: null,
  canonicalSource: "TMDB",
  lastSyncedAt: "2026-12-26T10:00:00.000Z",
  createdAt: "2026-12-01T10:00:00.000Z",
  referenceCount,
  stale: false,
  cachedLocales: ["en"],
  detailPath: `/app/media/movie/${id}`,
});

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

it("leads to each work, and deletes only one nobody follows", async () => {
  let deleted: string | undefined;
  server.use(
    http.get(apiUrl("/admin/cache"), () =>
      HttpResponse.json({
        items: [item("1", "Alien", 3), item("2", "Brazil", 0)],
        total: 2,
        hasMore: false,
        staleTotal: 0,
        orphanTotal: 1,
      }),
    ),
    http.delete(apiUrl("/admin/cache/*"), ({ request }) => {
      deleted = new URL(request.url).pathname;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  renderWithQuery(Page, {});

  const link = await screen.findByRole("link", { name: /Alien/ });
  expect(link.getAttribute("href")).toBe("/app/media/movie/1");
  expect(
    screen.queryByRole("button", {
      name: m.admin_cache_delete_item({ title: "Alien" }),
    }),
  ).toBeNull();

  await user.click(
    screen.getByRole("button", {
      name: m.admin_cache_delete_item({ title: "Brazil" }),
    }),
  );
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: m.common_delete(),
    }),
  );
  await waitFor(() => expect(deleted).toMatch(/MEDIA\/2$/i));
});
