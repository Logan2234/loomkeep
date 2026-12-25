import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ProgrammeBoardDesktop from "./ProgrammeBoardDesktop.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const children = createRawSnippet(() => ({ render: () => "<p>page</p>" }));

beforeEach(() => {
  visit("/app");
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
  Object.assign(appConfig, {
    socialEnabled: false,
    gamificationEnabled: false,
    chatEnabled: false,
  });
});

it("lists Messages, settings and the account's level in the V2", async () => {
  applyUiVersion(true);
  renderWithQuery(ProgrammeBoardDesktop, { children });

  const messages = await screen.findByRole("link", {
    name: `${m.chat_title()} 4`,
  });
  expect(messages.getAttribute("href")).toBe("/app/messages");
  // Once in the rail, once in the board that unfolds beside it.
  expect(
    screen.getAllByRole("link", { name: m.common_settings() }),
  ).toHaveLength(2);
  expect(
    await screen.findByText(m.gamification_level({ level: 1 })),
  ).toBeTruthy();
});

it("leaves the V1 as it was", () => {
  renderWithQuery(ProgrammeBoardDesktop, { children });

  expect(screen.getByText(m.common_menu())).toBeTruthy();
  expect(screen.queryByRole("link", { name: m.chat_title() })).toBeNull();
  expect(screen.queryByRole("link", { name: m.common_settings() })).toBeNull();
  expect(screen.queryByText(m.gamification_level({ level: 1 }))).toBeNull();
});
