import type {
  InstanceSettingsDto,
  UpdateInstanceSettingsRequestDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { DEFAULT_INSTANCE_SETTINGS } from "@loomkeep/shared/contracts";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Page from "./+page.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

let patched: UpdateInstanceSettingsRequestDto | null;

beforeEach(() => {
  instance.hosted = true;
  patched = null;
  auth.user = { id: "admin", role: "ADMIN" } as UserDto;
  const dto: InstanceSettingsDto = {
    values: { ...DEFAULT_INSTANCE_SETTINGS, socialEnabled: true },
    lockedBy: { socialEnabled: "SOCIAL_ENABLED" },
    missingEnv: {
      gamesDomainEnabled: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"],
    },
  };
  server.use(
    http.get(apiUrl("/admin/instance-settings"), () => HttpResponse.json(dto)),
    http.get(apiUrl("/admin/instance-settings/domain-accounts"), () =>
      HttpResponse.json({ MEDIA: 12, GAMES: 1, BOOKS: 0, MUSIC: 3 }),
    ),
    http.patch(apiUrl("/admin/instance-settings"), async ({ request }) => {
      patched = (await request.json()) as UpdateInstanceSettingsRequestDto;
      return HttpResponse.json({
        ...dto,
        values: { ...dto.values, ...patched },
      });
    }),
  );
});

const toggle = (label: string) =>
  screen.findByRole<HTMLButtonElement>("switch", { name: label });

describe("Admin instance settings", () => {
  it("locks a setting an env var pins and says which one", async () => {
    renderWithQuery(Page, {});

    expect((await toggle(m.common_social())).disabled).toBe(true);
    expect(
      screen.getByText(m.admin_settings_locked({ env: "SOCIAL_ENABLED" })),
    ).toBeTruthy();
  });

  it("saves a switch as soon as it's flipped", async () => {
    const user = userEvent.setup();
    renderWithQuery(Page, {});

    await user.click(await toggle(m.admin_settings_public_api_enabled()));

    await waitFor(() => expect(patched).toEqual({ publicApiEnabled: false }));
  });

  // The app reads the instance's surfaces from /config once at startup: a
  // switch flipped here must reach it without a reload.
  it("refreshes the app's config once a switch is saved", async () => {
    server.use(
      http.get(apiUrl("/config"), () =>
        HttpResponse.json({
          socialEnabled: true,
          chatEnabled: patched?.chatEnabled ?? false,
          gamificationEnabled: false,
          registrationEnabled: false,
          publicApiEnabled: true,
          domains: ["MEDIA", "BOOKS", "MUSIC"],
          adminMfaEnforced: true,
          version: "",
          gitSha: "",
          supportEmail: "",
        }),
      ),
    );
    appConfig.chatEnabled = false;
    const user = userEvent.setup();
    renderWithQuery(Page, {});

    await user.click(await toggle(m.admin_settings_chat()));

    await waitFor(() => expect(appConfig.chatEnabled).toBe(true));
  });

  it("shows a domain without its catalogue key as off, and names the key", async () => {
    renderWithQuery(Page, {});

    const games = await toggle(m.common_Games());
    expect(games.disabled).toBe(true);
    expect(games.getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByText(
        m.admin_settings_domain_missing_key({
          env: "TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET",
        }),
      ),
    ).toBeTruthy();
  });

  it("says how many accounts each domain would touch", async () => {
    renderWithQuery(Page, {});

    expect(
      await screen.findByText(
        m.admin_settings_domain_accounts_many({ count: 12 }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(m.admin_settings_domain_accounts_one({ count: 1 })),
    ).toBeTruthy();
  });

  it("turns a domain off for the instance", async () => {
    const user = userEvent.setup();
    renderWithQuery(Page, {});

    await user.click(await toggle(m.common_Music()));

    await waitFor(() => expect(patched).toEqual({ musicDomainEnabled: false }));
  });

  it("saves a rate limit on change, and ignores an out-of-range one", async () => {
    const user = userEvent.setup();
    renderWithQuery(Page, {});
    const free = await screen.findByRole<HTMLInputElement>("spinbutton", {
      name: new RegExp(m.admin_settings_rate_free()),
    });

    await user.clear(free);
    await user.type(free, "0");
    await user.tab();
    expect(patched).toBeNull();
    expect(free.value).toBe("60");

    await user.clear(free);
    await user.type(free, "120");
    await user.tab();
    await waitFor(() => expect(patched).toEqual({ apiRateLimitFree: 120 }));
  });

  // A self-host has no plans to tell apart.
  it("offers a self-host a single API rate limit", async () => {
    instance.hosted = false;
    renderWithQuery(Page, {});

    expect(
      await screen.findByRole("spinbutton", {
        name: new RegExp(m.admin_settings_rate_single()),
      }),
    ).toBeTruthy();
    expect(screen.getAllByRole("spinbutton")).toHaveLength(1);
  });
});

describe("Admin instance settings on a self-host", () => {
  beforeEach(() => {
    instance.hosted = false;
  });

  it("saves the instance's name once typed", async () => {
    const user = userEvent.setup();
    renderWithQuery(Page, {});
    const name = await screen.findByRole("textbox", {
      name: new RegExp(m.admin_settings_instance_name()),
    });

    await user.type(name, " Chez nous ");
    await user.tab();

    await waitFor(() => expect(patched).toEqual({ instanceName: "Chez nous" }));
  });

  it("offers the inactive account rule, not loomkeep.app's question", async () => {
    renderWithQuery(Page, {});

    expect(await toggle(m.admin_settings_inactive())).toBeTruthy();
    expect(
      screen.queryByRole("switch", { name: m.admin_settings_acquisition() }),
    ).toBeNull();
  });
});
