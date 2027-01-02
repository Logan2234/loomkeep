import type { RequestEvent } from "@sveltejs/kit";
import { describe, expect, it } from "vitest";
import { handle } from "./hooks.server";
import { getLocale } from "./lib/paraglide/runtime.js";

describe("server locale isolation", () => {
  it("resolves localized requests without mutating a readonly event", async () => {
    const request = new Request("https://loomkeep.example/", {
      headers: { "accept-language": "fr" },
    });
    const event = Object.freeze({ request }) as RequestEvent;
    const response = await handle({
      event,
      resolve: async (localizedEvent) => {
        expect(localizedEvent.request).toBeInstanceOf(Request);
        return new Response(getLocale());
      },
    });
    expect(await response.text()).toBe("fr");
    expect(event.request).toBe(request);
  });

  it("renders each request in its own locale and varies caches accordingly", async () => {
    const responses = await Promise.all(
      ["fr", "en"].map(async (locale) => {
        const request = new Request("https://loomkeep.example/", {
          headers: { "accept-language": locale },
        });
        return handle({
          event: { request } as RequestEvent,
          resolve: async (_event, options) => {
            await Promise.resolve();
            const html = `<html lang="%paraglide.lang%">${getLocale()}</html>`;
            const transformed = await options!.transformPageChunk!({
              html,
              done: true,
            });
            return new Response(transformed);
          },
        });
      }),
    );
    expect(await responses[0].text()).toBe('<html lang="fr">fr</html>');
    expect(await responses[1].text()).toBe('<html lang="en">en</html>');
    expect(responses[0].headers.get("vary")).toContain("Accept-Language");
    expect(responses[0].headers.get("vary")).toContain("Cookie");
  });
});

// A self-host install running this container directly (no Caddy in
// front, or one without equivalent headers) must still ship these — see
// SECURITY_HEADERS' own comment for why they're duplicated from the Caddyfile.
describe("security headers", () => {
  it("sets Permissions-Policy and Cross-Origin-Opener-Policy on every response", async () => {
    const request = new Request("https://loomkeep.example/");
    const response = await handle({
      event: { request } as RequestEvent,
      resolve: async (_event, options) => {
        const transformed = await options!.transformPageChunk!({
          html: "<html>%paraglide.lang%</html>",
          done: true,
        });
        return new Response(transformed);
      },
    });

    // camera=(self): the ISBN and profile QR scanners call getUserMedia from
    // the top-level page, which an empty allowlist would refuse.
    expect(response.headers.get("Permissions-Policy")).toBe(
      "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    );
    expect(response.headers.get("Cross-Origin-Opener-Policy")).toBe(
      "same-origin",
    );
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("sets Referrer-Policy and HSTS like the Caddyfile", async () => {
    const request = new Request("https://loomkeep.example/");
    const response = await handle({
      event: { request } as RequestEvent,
      resolve: async () => new Response("ok"),
    });

    expect(response.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    // No includeSubDomains here, unlike the Caddyfile: a self-hoster may
    // serve other plain-HTTP sites under the same domain.
    expect(response.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000",
    );
  });
});

// `/app` and the sign-in screens are sent as an empty shell: without these
// tags, a shared link to one of them has no preview at all.
describe("link preview of a client-rendered page", () => {
  async function head(routeId: string, path: string) {
    const url = new URL(path, "https://loomkeep.example");
    const response = await handle({
      event: {
        request: new Request(url),
        url,
        route: { id: routeId },
      } as RequestEvent,
      resolve: async (_event, options) =>
        new Response(
          await options!.transformPageChunk!({
            html: "<head></head>",
            done: true,
          }),
        ),
    });
    return response.text();
  }

  it("adds the tags to a shell", async () => {
    expect(await head("/app/u/[username]", "/app/u/someone")).toContain(
      '<meta property="og:title"',
    );
  });

  it("leaves a server-rendered page to its own head", async () => {
    expect(await head("/legal/transparency", "/legal/transparency")).toBe(
      "<head></head>",
    );
  });
});
