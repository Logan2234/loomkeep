import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SecuritySection from "./SecuritySection.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const USER = {
  id: "u1",
  username: "logan",
  email: "logan@example.com",
  emailVerified: true,
} as UserDto;

beforeEach(() => {
  applyUiVersion(true);
  auth.user = USER;
});
afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

it("says whether a username is free while typing, and saves only a free one", async () => {
  const saved = vi.fn();
  server.use(
    http.get(apiUrl("/auth/sessions"), () => HttpResponse.json([])),
    http.get(apiUrl("/users/me/username-availability"), ({ request }) =>
      HttpResponse.json({
        available: new URL(request.url).searchParams.get("value") !== "alice",
      }),
    ),
    http.patch(apiUrl("/users/me/username"), async ({ request }) => {
      saved(await request.json());
      return HttpResponse.json({ ...USER, username: "logan_w" });
    }),
  );
  const user = userEvent.setup();
  renderWithQuery(SecuritySection, {});

  await user.click(
    screen.getAllByRole("button", { name: new RegExp(m.common_edit()) })[0],
  );
  const dialog = within(screen.getByRole("dialog"));
  const field = dialog.getByRole("textbox", { name: m.common_username() });
  const save = dialog.getByRole("button", {
    name: m.common_save(),
  }) as HTMLButtonElement;
  expect(dialog.getByText(m.settings_username_yours())).toBeTruthy();
  expect(save.disabled).toBe(true);

  await user.clear(field);
  await user.type(field, "alice");
  expect(await dialog.findByText(m.settings_username_not_free())).toBeTruthy();
  expect(save.disabled).toBe(true);

  await user.clear(field);
  await user.type(field, "logan_w");
  expect(await dialog.findByText(m.settings_username_free())).toBeTruthy();
  expect(dialog.getByText(/\/app\/u\/logan_w/)).toBeTruthy();
  await user.click(save);

  await waitFor(() =>
    expect(saved).toHaveBeenCalledWith({ username: "logan_w" }),
  );
});
