import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

beforeEach(() => {
  visit("/app/settings/import");
  auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
  server.use(
    http.get(apiUrl("/import/last-run"), () =>
      HttpResponse.json({ run: null }),
    ),
    http.get(apiUrl("/import/availability"), () =>
      HttpResponse.json({ simkl: false }),
    ),
  );
});

afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

it("links to what can be imported, and only names the rest in the V2", async () => {
  applyUiVersion(true);
  renderWithQuery(Page, {});

  const trakt = await screen.findByRole("link", { name: /^Trakt/ });
  expect(trakt.getAttribute("href")).toBe("/app/settings/import/trakt");
  // Coming: a name in a line, where the settings search still leads.
  expect(screen.getByText("AniList").id).toBe("import-source-anilist");
  // Not set up on this instance: said so, without a way in.
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /^Simkl/ })).toBe(null),
  );
  expect(screen.getByText("Simkl")).toBeTruthy();
  // Another domain's sources stay with the domain turned off.
  expect(screen.queryByText("Goodreads")).toBe(null);
});
