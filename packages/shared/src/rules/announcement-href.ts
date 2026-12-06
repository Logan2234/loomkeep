/**
 * A site path or an http(s) URL — never `javascript:` or a protocol-relative
 * `//host`, which would turn the announcement's button into a script or an
 * open redirect for whoever can edit it.
 */
export function isSafeAnnouncementHref(href: string): boolean {
  if (href.startsWith("/")) return !href.startsWith("//");

  try {
    const { protocol } = new URL(href);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

/** Whether `href` leaves the site (and so opens in a new tab). */
export function isExternalAnnouncementHref(href: string): boolean {
  return !href.startsWith("/");
}
