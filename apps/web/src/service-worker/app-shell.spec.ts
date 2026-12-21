import { describe, expect, it, vi } from "vitest";
import {
  APP_SHELL_URL,
  isAppNavigation,
  navigateOrShell,
  storeShell,
} from "./app-shell.js";

const navigation = (path: string, method = "GET") => ({
  mode: "navigate" as const,
  method,
  url: `https://loomkeep.app${path}`,
});

describe("isAppNavigation", () => {
  it("takes a page load of the app, at any depth", () => {
    expect(isAppNavigation(navigation("/app"))).toBe(true);
    expect(isAppNavigation(navigation("/app/media/series/1399?tab=cast"))).toBe(
      true,
    );
  });

  it("leaves the public site, other requests and other methods alone", () => {
    expect(isAppNavigation(navigation("/"))).toBe(false);
    expect(isAppNavigation(navigation("/application"))).toBe(false);
    expect(isAppNavigation(navigation("/app", "POST"))).toBe(false);
    expect(
      isAppNavigation({ ...navigation("/app"), mode: "cors" as const }),
    ).toBe(false);
  });
});

describe("navigateOrShell", () => {
  const shell = new Response("<html>shell</html>");

  it("answers from the network while there is one", async () => {
    const page = new Response("<html>live</html>");
    const cache = { match: vi.fn() };

    const response = await navigateOrShell(
      new Request("https://loomkeep.app/app/games"),
      () => Promise.resolve(page),
      cache,
    );

    expect(response).toBe(page);
    expect(cache.match).not.toHaveBeenCalled();
  });

  it("falls back on the cached shell when the network fails", async () => {
    const cache = { match: vi.fn().mockResolvedValue(shell) };

    const response = await navigateOrShell(
      new Request("https://loomkeep.app/app/games"),
      () => Promise.reject(new TypeError("Failed to fetch")),
      cache,
    );

    expect(response).toBe(shell);
    expect(cache.match).toHaveBeenCalledWith(APP_SHELL_URL, {
      ignoreVary: true,
    });
  });

  it("lets the network error through when no shell was cached", async () => {
    const cache = { match: vi.fn().mockResolvedValue(undefined) };

    await expect(
      navigateOrShell(
        new Request("https://loomkeep.app/app"),
        () => Promise.reject(new TypeError("Failed to fetch")),
        cache,
      ),
    ).rejects.toThrow("Failed to fetch");
  });
});

describe("storeShell", () => {
  it("caches the app's page", async () => {
    const response = new Response("<html>shell</html>");
    const fetchShell = vi.fn().mockResolvedValue(response);
    const cache = { put: vi.fn() };

    await storeShell(fetchShell, cache);

    expect(fetchShell).toHaveBeenCalledWith(APP_SHELL_URL);
    expect(cache.put).toHaveBeenCalledWith(APP_SHELL_URL, response);
  });

  it("keeps no error page as the shell", async () => {
    const cache = { put: vi.fn() };

    await storeShell(
      () => Promise.resolve(new Response("down", { status: 502 })),
      cache,
    );

    expect(cache.put).not.toHaveBeenCalled();
  });

  it("keeps no page reached through a redirect", async () => {
    const redirected = new Response("<html>sign in</html>");
    Object.defineProperty(redirected, "redirected", { value: true });
    const cache = { put: vi.fn() };

    await storeShell(() => Promise.resolve(redirected), cache);

    expect(cache.put).not.toHaveBeenCalled();
  });
});
