import { browser } from "$app/env";

/** Also read by app.html before first paint, and by the server. */
export const UI_VERSION_COOKIE = "lk-ui";
const V2 = "v2";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/**
 * Shows the V2 interface or the current one, and remembers it on this device.
 * The V2 is only known once signed in, yet the public pages have one too: a
 * cookie, unlike localStorage, also reaches the server that renders them.
 */
export function applyUiVersion(isV2: boolean): void {
  const root = document.documentElement;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const maxAge = isV2 ? MAX_AGE_SECONDS : 0;
  document.cookie = `${UI_VERSION_COOKIE}=${V2}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;

  if (isV2) root.dataset.ui = V2;
  else delete root.dataset.ui;
}

export const isUiV2Cookie = (value: string | undefined): boolean =>
  value === V2;

/** In the browser only: markup the server renders is swapped with `v2:`. */
export const isUiV2 = (): boolean =>
  browser && document.documentElement.dataset.ui === V2;
