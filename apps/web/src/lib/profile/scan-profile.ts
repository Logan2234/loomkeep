import {
  BarcodeFormat,
  isNativeScanAvailable,
  scanNatively,
} from "#lib/native/scan.js";
import { m } from "#lib/paraglide/messages.js";
import { profileUsernameFromQr } from "#lib/share/scan-codes.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { goto } from "$app/navigation";
import { profilePath } from "@loomkeep/shared/rules";

/**
 * Reads someone's profile QR and opens their profile: the native scanner in
 * the app, `openInAppScanner` (ScanProfileModal) in a browser.
 */
export async function scanProfile(openInAppScanner: () => void) {
  if (!isNativeScanAvailable()) {
    openInAppScanner();
    return;
  }

  let code: string | null;

  try {
    code = await scanNatively(BarcodeFormat.QrCode);
  } catch {
    toast.error(m.scan_unavailable());
    return;
  }

  if (code === null) return;

  const username = profileUsernameFromQr(code, location.origin);
  if (username) await goto(profilePath(username));
  else toast.error(m.scan_profile_invalid_code());
}
