import {
  isNativeBrowserAvailable,
  openInAppBrowser,
} from "#lib/native/browser.js";
import * as env from "$app/env/public";

// Built client-side rather than bouncing through an API redirect endpoint:
// a same-origin server redirect (GET /api/simkl/connect -> 302) was
// silently swallowed by the browser on this same-origin navigation (seen
// as a 200 with a Location header, no actual redirect) — going straight to
// simkl.com from a plain <a href> sidesteps whatever intercepted that hop.

/** Where Simkl asks for the member's agreement; null on an instance without a key. */
export function simklAuthorizeUrl(): string | null {
  const clientId = env.PUBLIC_SIMKL_CLIENT_ID;
  if (!clientId) return null;
  const redirectUri = `${window.location.origin}/app/settings/import/simkl/callback`;
  return `https://simkl.com/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
}

/**
 * In the Android app, Simkl opens over the app so its redirect comes back
 * into it (MOB-09) rather than into Chrome, without the app's session.
 */
export function openSimkl(event: MouseEvent, url: string): void {
  if (!isNativeBrowserAvailable()) return;
  event.preventDefault();
  void openInAppBrowser(url);
}
