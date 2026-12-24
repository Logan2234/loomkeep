import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it } from "vitest";
import ListsPage from "./+page.svelte";

const list = (id: string, title: string, over: object = {}) => ({
  id,
  title,
  description: null,
  kind: "COLLECTION",
  visibility: "PRIVATE",
  createdAt: "2026-10-01T00:00:00Z",
  updatedAt: "2026-10-01T00:00:00Z",
  author: { id: "emma", username: "emma", displayName: "Emma" },
  role: "OWNER",
  itemCount: 3,
  previewImageUrls: [],
  ...over,
});

const serve = (lists: object[]) =>
  server.use(
    http.get(apiUrl("/lists/editable"), () => HttpResponse.json(lists)),
  );

beforeEach(() => {
  applyUiVersion(true);
  appConfig.socialEnabled = true;
});
afterEach(() => {
  applyUiVersion(false);
  appConfig.socialEnabled = false;
});

it("names a shared list's owner, and narrows down by type", async () => {
  serve([
    list("top", "Top 10", { kind: "RANKED" }),
    list("duo", "Movie nights", { role: "EDITOR" }),
  ]);
  renderWithQuery(ListsPage, {});

  const shared = await screen.findByRole("link", { name: /Movie nights/ });
  expect(shared.getAttribute("href")).toBe("/app/lists/duo");
  expect(shared.textContent).toContain(
    m.list_owned_by_editor({ name: "Emma" }),
  );

  await userEvent.click(
    screen.getByRole("button", { name: m.common_filters() }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: m.lists_kind_ranked() }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /Movie nights/ })).toBeNull(),
  );
  expect(screen.getByRole("link", { name: /Top 10/ })).toBeTruthy();
});

it("offers a first list to who has none", async () => {
  serve([]);
  renderWithQuery(ListsPage, {});

  expect(await screen.findByText(m.lists_none_yet())).toBeTruthy();
  await userEvent.click(
    screen.getByRole("button", { name: m.lists_create_button() }),
  );
  expect(await screen.findByRole("dialog")).toBeTruthy();
});
