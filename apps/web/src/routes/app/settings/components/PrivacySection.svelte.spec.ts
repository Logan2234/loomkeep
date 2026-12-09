import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PrivacySection from "./PrivacySection.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

function privacy(profileAccess: string, previewAudiences: string[]) {
  server.use(
    http.get(apiUrl("/social/me/privacy"), () =>
      HttpResponse.json({ profileAccess, settings: [], previewAudiences }),
    ),
  );
}

beforeEach(() => {
  auth.user = {
    username: "camille",
    enabledDomains: ["MEDIA"],
  } as unknown as UserDto;
  appConfig.socialEnabled = true;
});

afterEach(() => {
  auth.user = null;
  appConfig.socialEnabled = false;
});

describe("PrivacySection — see my profile as", () => {
  it("links to a preview for each audience whose view differs", async () => {
    privacy("PRIVATE", ["STRANGER", "FRIEND"]);
    renderWithQuery(PrivacySection, {});

    const stranger = await screen.findByRole("link", {
      name: m.profile_preview_stranger(),
    });
    expect(stranger.getAttribute("href")).toBe("/app/u/camille?as=stranger");
    expect(
      screen
        .getByRole("link", { name: m.profile_preview_friend() })
        .getAttribute("href"),
    ).toBe("/app/u/camille?as=friend");
  });

  it("offers no preview to a Figurant", async () => {
    privacy("GHOST", []);
    renderWithQuery(PrivacySection, {});

    await screen.findByText(m.settings_privacy_preview_nobody());
    expect(
      screen.queryByRole("link", { name: m.profile_preview_stranger() }),
    ).toBeNull();
  });
});
