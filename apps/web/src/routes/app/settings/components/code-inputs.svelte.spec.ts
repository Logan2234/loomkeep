import type { MfaStatusDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MfaSection from "./MfaSection.svelte";
import SecuritySection from "./SecuritySection.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

// Codes are pasted from an authenticator or an email, often with spaces
// around or inside them; a `maxlength` counting those spaces used to cut
// digits off before they could be trimmed.
const PASTED_CODES = [" 123456", "123 456", "123456\n"];

const MFA_STATUS: MfaStatusDto = {
  totpEnabled: false,
  emailEnabled: false,
  recoveryCodesRemaining: 0,
  webauthnCredentials: [],
  passwordlessEnabled: false,
};

let sentCode: unknown;

afterEach(() => applyUiVersion(false));

beforeEach(() => {
  sentCode = undefined;
  auth.user = {
    id: "u1",
    username: "logan",
    email: "logan@example.com",
    emailVerified: true,
  } as UserDto;
  server.use(
    http.get(apiUrl("/users/me/mfa"), () => HttpResponse.json(MFA_STATUS)),
    http.get(apiUrl("/auth/sessions"), () => HttpResponse.json([])),
  );
});

async function pasteCode(
  user: ReturnType<typeof userEvent.setup>,
  code: string,
) {
  const dialog = screen.getByRole("dialog");
  await user.click(
    within(dialog).getByRole("textbox", { name: m.common_code() }),
  );
  await user.paste(code);
  return dialog;
}

describe("TOTP setup confirmation code", () => {
  beforeEach(() => {
    server.use(
      http.post(apiUrl("/users/me/mfa/totp/setup"), () =>
        HttpResponse.json({
          secret: "JBSWY3DPEHPK3PXP",
          otpauthUri: "otpauth://totp/Loomkeep:logan?secret=JBSWY3DPEHPK3PXP",
        }),
      ),
      http.post(apiUrl("/users/me/mfa/totp/confirm"), async ({ request }) => {
        sentCode = ((await request.json()) as { code: string }).code;
        return HttpResponse.json({ recoveryCodes: null });
      }),
    );
  });

  it.each(PASTED_CODES)("keeps every digit of %j", async (pasted) => {
    const user = userEvent.setup();
    renderWithQuery(MfaSection, {});

    await user.click(
      await screen.findByRole("switch", { name: m.auth_mfa_totp_label() }),
    );
    const next = await screen.findByRole("button", { name: m.common_next() });
    await waitFor(() =>
      expect((next as HTMLButtonElement).disabled).toBe(false),
    );
    await user.click(next);
    const dialog = await pasteCode(user, pasted);
    await user.click(
      within(dialog).getByRole("button", { name: m.common_enable() }),
    );

    await waitFor(() => expect(sentCode).toBe("123456"));
  });
});

describe("email change confirmation code", () => {
  beforeEach(() => {
    server.use(
      http.patch(apiUrl("/users/me/email"), () =>
        HttpResponse.json(null, { status: 200 }),
      ),
      http.patch(apiUrl("/users/me/email/confirm"), async ({ request }) => {
        sentCode = ((await request.json()) as { code: string }).code;
        return HttpResponse.json(auth.user);
      }),
    );
  });

  it.each(PASTED_CODES)("keeps every digit of %j", async (pasted) => {
    const user = userEvent.setup();
    renderWithQuery(SecuritySection, {});

    const emailRow = document.getElementById("email")!;
    await user.click(
      within(emailRow).getByRole("button", { name: m.common_edit() }),
    );
    const form = screen.getByRole("dialog");
    await user.type(
      within(form).getByRole("textbox", {
        name: new RegExp(`^${m.settings_new_email_label()}`),
      }),
      "new@example.com",
    );
    await user.click(
      within(form).getByRole("button", { name: m.common_save() }),
    );

    await screen.findByText(m.settings_confirmation_sent(), { exact: false });
    const dialog = await pasteCode(user, pasted);
    await user.click(
      within(dialog).getByRole("button", { name: m.common_confirm() }),
    );

    await waitFor(() => expect(sentCode).toBe("123456"));
  });

  it("sends a pasted code by itself from the six boxes of the V2", async () => {
    applyUiVersion(true);
    const user = userEvent.setup();
    renderWithQuery(SecuritySection, {});

    await user.click(
      screen.getAllByRole("button", { name: m.common_edit() })[1],
    );
    await user.type(
      await screen.findByLabelText(
        new RegExp(`^${m.settings_new_email_label()}`),
      ),
      "new@example.com{Enter}",
    );
    const boxes = await screen.findAllByRole("textbox");
    expect(boxes).toHaveLength(6);
    await user.click(boxes[0]);
    await user.paste("123 456");

    await waitFor(() => expect(sentCode).toBe("123456"));
  });
});
