import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  disablePush,
  enablePush,
  forgetPushHere,
  isPushEnabledHere,
  restorePushHere,
} from "./push";

vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

/** A browser that supports push, its permission settable. */
function stubBrowser() {
  let subscription: object | null = null;
  const pushManager = {
    getSubscription: () => Promise.resolve(subscription),
    subscribe: vi.fn(() => {
      subscription = {
        endpoint: "https://push.example/1",
        toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }),
        unsubscribe: () => {
          subscription = null;
          return Promise.resolve(true);
        },
      };
      return Promise.resolve(subscription);
    }),
  };
  const notification = {
    permission: "granted",
    requestPermission: vi.fn(() => Promise.resolve(notification.permission)),
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve({ pushManager }) },
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", notification);
  return { pushManager, notification };
}

const signIn = (id: string) => {
  auth.user = { id } as UserDto;
};

describe("restorePushHere", () => {
  let browser: ReturnType<typeof stubBrowser>;

  beforeEach(() => {
    browser = stubBrowser();
    const done = () => new HttpResponse(null, { status: 204 });
    server.use(
      http.get(apiUrl("/notifications/push/public-key"), () =>
        HttpResponse.json({ publicKey: "AAAA", nativeEnabled: false }),
      ),
      http.post(apiUrl("/notifications/push/subscribe"), done),
      http.delete(apiUrl("/notifications/push/subscribe"), done),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
    localStorage.clear();
    auth.user = null;
  });

  // The switch went off by itself each time a session died.
  it("turns push back on when the same account signs in again", async () => {
    signIn("u1");
    await enablePush();
    await forgetPushHere();
    expect(await isPushEnabledHere()).toBe(false);

    await restorePushHere("u1");

    expect(await isPushEnabledHere()).toBe(true);
  });

  it("leaves it off for another account, and for the first one after that", async () => {
    signIn("u1");
    await enablePush();
    await forgetPushHere();

    await restorePushHere("u2");
    await restorePushHere("u1");

    expect(await isPushEnabledHere()).toBe(false);
  });

  it("leaves it off once switched off by hand", async () => {
    signIn("u1");
    await enablePush();
    await disablePush();

    await restorePushHere("u1");

    expect(await isPushEnabledHere()).toBe(false);
  });

  it("never asks for a permission that was withdrawn", async () => {
    signIn("u1");
    await enablePush();
    await forgetPushHere();
    browser.notification.permission = "default";
    browser.notification.requestPermission.mockClear();

    await restorePushHere("u1");

    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
  });

  it("covers a device where push was on before the account was kept", async () => {
    await browser.pushManager.subscribe();
    await restorePushHere("u1");
    await forgetPushHere();

    await restorePushHere("u1");

    expect(await isPushEnabledHere()).toBe(true);
  });
});
