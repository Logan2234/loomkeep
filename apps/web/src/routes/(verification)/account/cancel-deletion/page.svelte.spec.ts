import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { fireEvent, screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CancelDeletionPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

let calls: number;

beforeEach(() => {
  calls = 0;
  visit("/account/cancel-deletion?token=one-time");
  // The link works once: the API clears the token with the deletion.
  server.use(
    http.post(apiUrl("/users/deletion/cancel"), () => {
      calls++;
      return calls === 1
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json(
            { code: ErrorCode.UserDeletionCancelLinkInvalid },
            { status: 400 },
          );
    }),
  );
});

it("keeps the cancellation once the single-use link has been spent", async () => {
  renderWithQuery(CancelDeletionPage, {});
  expect(await screen.findByText(m.cancel_deletion_done_title())).toBeTruthy();

  // Coming back to the tab used to send the spent token again.
  await fireEvent(window, new Event("visibilitychange"));
  await fireEvent(window, new Event("focus"));
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(calls).toBe(1);
  expect(screen.getByText(m.cancel_deletion_done_title())).toBeTruthy();
});

describe("in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
  });

  const passwordHref = async () =>
    (
      await screen.findByRole("link", {
        name: m.settings_change_password_title(),
      })
    ).getAttribute("href");

  it("offers to change the password from the settings, signed in", async () => {
    auth.user = {
      email: "lea@example.com",
      deletionScheduledFor: "2026-12-31T00:00:00Z",
    } as UserDto;
    renderWithQuery(CancelDeletionPage, {});

    expect(await passwordHref()).toBe("/app/settings/security#password");
    // The app's own warning goes with it.
    expect(auth.user?.deletionScheduledFor).toBe(null);
  });

  it("offers it by email, signed out", async () => {
    renderWithQuery(CancelDeletionPage, {});

    expect(await passwordHref()).toBe("/forgot-password");
  });

  it("says a dead link is dead", async () => {
    server.use(
      http.post(apiUrl("/users/deletion/cancel"), () =>
        HttpResponse.json(
          { code: ErrorCode.UserDeletionCancelLinkInvalid },
          { status: 400 },
        ),
      ),
    );
    renderWithQuery(CancelDeletionPage, {});

    expect(await screen.findByText(m.link_dead_title())).toBeTruthy();
  });
});
