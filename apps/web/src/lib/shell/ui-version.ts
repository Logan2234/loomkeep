const COOKIE = "lk-ui";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/**
 * Shows the V2 interface or the current one, and remembers it on this device.
 * The V2 is only known once signed in, yet the public pages have one too: a
 * cookie, unlike localStorage, also reaches the server that renders them.
 * app.html reads it back before first paint; keep both in sync.
 */
export function applyUiVersion(isV2: boolean): void {
  const root = document.documentElement;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const maxAge = isV2 ? MAX_AGE_SECONDS : 0;
  document.cookie = `${COOKIE}=v2; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;

  if (isV2) root.dataset.ui = "v2";
  else delete root.dataset.ui;
}
