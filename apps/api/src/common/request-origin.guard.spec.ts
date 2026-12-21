import { ErrorCode } from "@loomkeep/shared/catalog";
import type { ExecutionContext } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { RequestOriginGuard } from "./request-origin.guard";

const guard = new RequestOriginGuard({
  get: (key: string) =>
    key === "WEB_ORIGIN"
      ? "https://loomkeep.app, http://localhost:5173"
      : undefined,
} as unknown as ConfigService);

function request(
  method: string,
  headers: Record<string, string>,
): ExecutionContext {
  return {
    getType: () => "http",
    switchToHttp: () => ({
      getRequest: () => ({
        method,
        headers: { host: "loomkeep.app", ...headers },
      }),
    }),
  } as unknown as ExecutionContext;
}

const withCookie = (origin?: string) => ({
  cookie: "lk_access=x",
  ...(origin ? { origin } : {}),
});

describe("RequestOriginGuard", () => {
  it("refuses a write carrying the session from a sibling subdomain", () => {
    expect(() =>
      guard.canActivate(
        request("POST", withCookie("https://feedback.loomkeep.app")),
      ),
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.AuthOriginRefused,
      }) as Error,
    );
    expect(() =>
      guard.canActivate(request("DELETE", withCookie("null"))),
    ).toThrow();
  });

  it("lets the web app's own origins write", () => {
    expect(
      guard.canActivate(request("POST", withCookie("https://loomkeep.app"))),
    ).toBe(true);
    expect(
      guard.canActivate(request("PATCH", withCookie("http://localhost:5173"))),
    ).toBe(true);
  });

  // A self-hoster reaching the instance by its LAN address, not WEB_ORIGIN.
  it("lets a same-origin write through whatever WEB_ORIGIN says", () => {
    const lan = {
      getType: () => "http",
      switchToHttp: () => ({
        getRequest: () => ({
          method: "PUT",
          headers: {
            host: "192.168.1.10:8080",
            cookie: "lk_access=x",
            origin: "http://192.168.1.10:8080",
          },
        }),
      }),
    } as unknown as ExecutionContext;
    expect(guard.canActivate(lan)).toBe(true);
  });

  it("leaves reads, cookie-less calls and origin-less clients alone", () => {
    expect(
      guard.canActivate(request("GET", withCookie("https://evil.example"))),
    ).toBe(true);
    // One-click unsubscribe, webhooks, API keys: no session to ride.
    expect(
      guard.canActivate(request("POST", { origin: "https://mail.example" })),
    ).toBe(true);
    // Native widgets and server-to-server calls send no Origin.
    expect(guard.canActivate(request("POST", withCookie()))).toBe(true);
  });
});
