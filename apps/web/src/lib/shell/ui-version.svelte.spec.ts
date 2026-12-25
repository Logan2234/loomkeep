import { initAuth } from "#lib/api/auth.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyUiVersion } from "./ui-version";

const shownVersion = () => document.documentElement.dataset.ui;

const answerMe = (uiV2: boolean, status = 200) =>
  server.use(
    http.get(apiUrl("/users/me"), () =>
      HttpResponse.json({ locale: "en", uiV2 }, { status }),
    ),
  );

beforeEach(() => {
  applyUiVersion(false);
  server.use(
    http.get(apiUrl("/users/me/entitlement"), () =>
      HttpResponse.json({ isPremium: false }),
    ),
  );
});

describe("interface version", () => {
  it("switches a listed account to the V2 and remembers it on the device", async () => {
    answerMe(true);

    await initAuth();

    expect(shownVersion()).toBe("v2");
    expect(document.cookie).toContain("lk-ui=v2");
  });

  it("goes back to the V1 once the account is off the list", async () => {
    applyUiVersion(true);
    answerMe(false);

    await initAuth();

    expect(shownVersion()).toBeUndefined();
    // happy-dom drops an expired cookie from the next millisecond on.
    await vi.waitFor(() => expect(document.cookie).not.toContain("lk-ui=v2"));
  });

  it("keeps the device's version when the account can't be read", async () => {
    applyUiVersion(true);
    answerMe(false, 503);

    await initAuth();

    expect(shownVersion()).toBe("v2");
  });
});
