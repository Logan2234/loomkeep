import type { UserDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
import { bell } from "#lib/notifications/bell.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, within } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { createRawSnippet, tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DesktopSidebar from "./DesktopSidebar.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const children = createRawSnippet(() => ({ render: () => "<p>page</p>" }));
const listed = () =>
  within(screen.getByRole("navigation"))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

const titleShown = () =>
  !screen.getByText(m.common_library()).closest('[aria-hidden="true"]');

beforeEach(() => {
  visit("/app");
  localStorage.setItem(STORAGE_KEYS.railPinned, "true");
  auth.user = {
    username: "logan",
    displayName: "Logan",
    enabledDomains: ["MEDIA", "BOOKS"],
  } as UserDto;
  Object.assign(appConfig, {
    socialEnabled: true,
    gamificationEnabled: true,
    chatEnabled: true,
  });
  server.use(
    http.get(apiUrl("/announcement"), () =>
      HttpResponse.json({ announcement: null }),
    ),
    http.get(apiUrl("/chat/unread"), () =>
      HttpResponse.json({ count: 3, works: 1 }),
    ),
    http.get(apiUrl("/gamification/me"), () => HttpResponse.json({ xp: 0 })),
  );
});

afterEach(() => {
  applyUiVersion(false);
  localStorage.clear();
  Object.assign(appConfig, {
    socialEnabled: false,
    gamificationEnabled: false,
    chatEnabled: false,
  });
});

it("lists Messages with its unread count in the V2", async () => {
  applyUiVersion(true);
  renderWithQuery(DesktopSidebar, { children });

  const messages = await screen.findByRole("link", {
    name: `${m.chat_title()} 4`,
  });
  expect(messages.getAttribute("href")).toBe("/app/messages");
});

it("holds the bell under Messages in the V2, in the admin too", async () => {
  applyUiVersion(true);
  bell.badge = 6;
  const { unmount } = renderWithQuery(DesktopSidebar, { children });

  const link = await screen.findByRole("link", {
    name: `${m.common_notifications()} 6`,
  });
  expect(listed().slice(0, 4)).toEqual([
    "/app",
    "/app/search",
    "/app/messages",
    "/app/notifications",
  ]);

  await fireEvent.click(link);
  expect(bell.open).toBe(true);
  expect(bell.trigger).toBe(link);
  await fireEvent.click(link);
  expect(bell.open).toBe(false);

  unmount();
  visit("/app/admin");
  renderWithQuery(DesktopSidebar, { children });
  expect(
    screen.getByRole("link", { name: `${m.common_notifications()} 6` }),
  ).toBeTruthy();
  bell.badge = 0;
});

it("draws the admin's entries as the app's, with what waits behind them", async () => {
  applyUiVersion(true);
  auth.user = { ...auth.user, role: "ADMIN" } as UserDto;
  server.use(
    http.get(apiUrl("/admin/reports/pending-count"), () =>
      HttpResponse.json({ count: 2 }),
    ),
    http.get(apiUrl("/admin/update"), () =>
      HttpResponse.json({ enabled: true, updateAvailable: true }),
    ),
  );
  visit("/app/admin");
  renderWithQuery(DesktopSidebar, { children });

  const reports = await screen.findByRole("link", {
    name: `${m.admin_social_reports_title()} 2`,
  });
  const services = await screen.findByRole("link", {
    name: new RegExp(`^${m.admin_update_badge()} ${m.admin_services_title()}`),
  });

  for (const link of [reports, services]) {
    expect(link.classList).toContain("nav-link");
  }
});

it("keeps settings and the account, with its level, apart from the V2's list", async () => {
  applyUiVersion(true);
  renderWithQuery(DesktopSidebar, { children });

  expect(
    await screen.findByText(m.gamification_level({ level: 1 })),
  ).toBeTruthy();
  const settings = screen.getByRole("link", { name: m.common_settings() });
  expect(settings.getAttribute("href")).toBe("/app/settings");
  expect(listed()).not.toContain("/app/settings");
  expect(listed()).not.toContain("/app/profile");
});

it("writes no level where the instance has no gamification", async () => {
  applyUiVersion(true);
  appConfig.gamificationEnabled = false;
  renderWithQuery(DesktopSidebar, { children });

  await screen.findByRole("link", { name: `${m.chat_title()} 4` });
  expect(screen.queryByText(m.gamification_level({ level: 1 }))).toBeNull();
});

it("stays folded under the pointer in the V2, until its button opens it", async () => {
  applyUiVersion(true);
  localStorage.setItem(STORAGE_KEYS.railPinned, "false");
  const { container } = renderWithQuery(DesktopSidebar, { children });

  await fireEvent.mouseEnter(container.querySelector("aside")!);
  expect(titleShown()).toBe(false);

  await fireEvent.click(
    screen.getByRole("button", { name: m.nav_expand_menu() }),
  );
  expect(titleShown()).toBe(true);
  expect(localStorage.getItem(STORAGE_KEYS.railPinned)).toBe("true");

  const collapse = screen.getByRole("button", { name: m.nav_collapse_menu() });
  await vi.waitFor(() => expect(document.activeElement).toBe(collapse));
  await fireEvent.click(collapse);
  expect(titleShown()).toBe(false);
  expect(localStorage.getItem(STORAGE_KEYS.railPinned)).toBe("false");
});

it("folds in the V2's settings, where its button still opens it", async () => {
  applyUiVersion(true);
  visit("/app/settings");
  renderWithQuery(DesktopSidebar, { children });

  await fireEvent.click(
    screen.getByRole("button", { name: m.nav_expand_menu() }),
  );
  expect(titleShown()).toBe(true);
});

it("still unfolds under the pointer in the V1", async () => {
  localStorage.clear();
  const { container } = renderWithQuery(DesktopSidebar, { children });

  await fireEvent.mouseEnter(container.querySelector("aside")!);
  expect(screen.getByText(m.nav_section_library())).toBeTruthy();
});

it("leaves the V1 as it was", async () => {
  const { client } = renderWithQuery(DesktopSidebar, { children });
  // The home's level widget shares this entry.
  client.setQueryData(keys.gamification.progression(), { xp: 0 });
  await tick();

  expect(listed()).not.toContain("/app/messages");
  expect(screen.queryByRole("link", { name: m.common_settings() })).toBeNull();
  expect(screen.getByText(m.nav_section_library())).toBeTruthy();
  expect(screen.queryByText(m.gamification_level({ level: 1 }))).toBeNull();
});
