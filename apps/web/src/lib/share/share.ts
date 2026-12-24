import { profilePath } from "@loomkeep/shared/rules";
import { isNativeShareAvailable, shareNatively } from "../native/share";

/** Absolute link to a profile: what the share sheet and the QR code carry. */
export const profileUrl = (username: string): string =>
  `${window.location.origin}${profilePath(username)}`;

/** Absolute link to a work's page: what the share sheet, the copy and the QR code carry. */
export const workUrl = (href: string): string =>
  `${window.location.origin}${href}`;

/** Whether there is a system share sheet to hand a link to. */
export const canShareLink = (): boolean =>
  isNativeShareAvailable() || typeof navigator.share === "function";

/** Hands a link to the system share sheet; closing it isn't a failure. */
export async function shareLink(link: {
  title: string;
  url: string;
}): Promise<void> {
  if (isNativeShareAvailable()) return shareNatively(link);

  try {
    await navigator.share(link);
  } catch (err) {
    if (!(err instanceof DOMException && err.name === "AbortError")) throw err;
  }
}
