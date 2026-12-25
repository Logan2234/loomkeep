import type { FeatureFlagsDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import Page from "./+page.svelte";

describe("Admin feature flags", () => {
  it("saves the V2 list and shows it as the API stored it", async () => {
    auth.user = { id: "admin", role: "ADMIN" } as UserDto;
    let stored = "alice@example.com";
    let sent: FeatureFlagsDto | null = null;
    server.use(
      http.get(apiUrl("/admin/feature-flags"), () =>
        HttpResponse.json({ uiV2Emails: stored }),
      ),
      http.put(apiUrl("/admin/feature-flags"), async ({ request }) => {
        sent = (await request.json()) as FeatureFlagsDto;
        stored = "alice@example.com, bob@example.com";
        return HttpResponse.json({ uiV2Emails: stored });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(Page, {});

    const field = await screen.findByRole<HTMLTextAreaElement>("textbox", {
      name: m.admin_flags_ui_v2(),
    });
    expect(field.value).toBe("alice@example.com");

    await user.type(field, ",Bob@example.com");
    await user.click(screen.getByRole("button", { name: m.common_save() }));

    await waitFor(() => expect(field.value).toBe(stored));
    expect(sent).toEqual({ uiV2Emails: "alice@example.com,Bob@example.com" });
  });
});
