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
import VerifyEmailPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

let calls: number;

beforeEach(() => {
  calls = 0;
  visit("/verify-email?token=one-time");
  // The token is single-use: the API deletes it on the first call.
  server.use(
    http.post(apiUrl("/auth/verify-email"), () => {
      calls++;
      return calls === 1
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json(
            { code: ErrorCode.AuthInvalidVerificationToken },
            { status: 401 },
          );
    }),
  );
});

it("keeps the success once the single-use link has been spent", async () => {
  renderWithQuery(VerifyEmailPage, {});
  expect(await screen.findByText(m.auth_verify_email_done())).toBeTruthy();

  // Coming back to the tab used to send the spent token again.
  await fireEvent(window, new Event("visibilitychange"));
  await fireEvent(window, new Event("focus"));
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(calls).toBe(1);
  expect(screen.getByText(m.auth_verify_email_done())).toBeTruthy();
});

describe("in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
  });

  const refuse = (status: number) =>
    server.use(
      http.post(apiUrl("/auth/verify-email"), () =>
        HttpResponse.json(
          { code: ErrorCode.AuthInvalidVerificationToken },
          { status },
        ),
      ),
    );

  it("sends another link when this one is dead", async () => {
    auth.user = { email: "lea@example.com", emailVerified: false } as UserDto;
    let sent = 0;
    refuse(401);
    server.use(
      http.post(apiUrl("/auth/verification/resend"), () => {
        sent++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithQuery(VerifyEmailPage, {});

    await fireEvent.click(
      await screen.findByRole("button", { name: m.auth_verify_email_resend() }),
    );
    expect(
      await screen.findByText(m.auth_register_check_email_sent()),
    ).toBeTruthy();
    expect(sent).toBe(1);
  });

  it("doesn't alarm who opens a spent link again", async () => {
    auth.user = { email: "lea@example.com", emailVerified: true } as UserDto;
    refuse(401);
    renderWithQuery(VerifyEmailPage, {});

    expect(
      await screen.findByText(m.auth_verify_email_confirmed_title()),
    ).toBeTruthy();
    expect(screen.queryByText(m.link_dead_title())).toBe(null);
  });

  it("offers to try again when the server is the one failing", async () => {
    refuse(500);
    renderWithQuery(VerifyEmailPage, {});

    expect(
      await screen.findByRole("button", { name: m.common_retry() }),
    ).toBeTruthy();
    expect(screen.queryByText(m.link_dead_title())).toBe(null);
  });
});
