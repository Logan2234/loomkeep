import { findMusicByBarcode } from "#lib/api/client.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import {
  BarcodeFormat,
  isNativeScanAvailable,
  scanNatively,
} from "#lib/native/scan.js";
import { m } from "#lib/paraglide/messages.js";
import { isDiscBarcode, isIsbnBarcode } from "#lib/share/scan-codes.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { goto } from "$app/navigation";
import { workPath } from "@loomkeep/shared/rules";

/** A book's ISBN, or a disc's barcode (MUS-70). */
type ScanKind = "isbn" | "disc";

/**
 * The search's barcode reader (mobile only): Google's scanner in the Android
 * app, else the web's, which the page shows while `open` is set. Call it while
 * a component initialises.
 */
export function createBarcodeScan({
  kind,
  onIsbn,
}: {
  /** What the tab in use reads; null where there's nothing to scan. */
  kind: () => ScanKind | null;
  onIsbn: (isbn: string) => void;
}) {
  // Feature-detected, since BarcodeDetector is Chrome/Edge-only today: no
  // button rather than a scanner that can never decode anything.
  const supported =
    typeof window !== "undefined" &&
    (isNativeScanAvailable() || "BarcodeDetector" in window);

  let open = $state<ScanKind | null>(null);
  // The native scanner is open: another tap would start a second one.
  let discScanning = $state(false);

  // A disc's barcode leads to its album's page, which offers to add it as
  // owned, in its format.
  const discMut = createApiMutation(() => ({
    mutate: (code: string) => findMusicByBarcode(code),
    onSuccess: (match) => {
      const params = new URLSearchParams({ scanned: "1" });
      if (match.format) params.set("format", match.format);
      void goto(
        `${workPath({ domain: "MUSIC", sourceId: match.sourceId })}?${params}`,
      );
    },
    errorToast: true,
  }));

  /** The code read by Google's scanner; null when there's none to use. */
  async function readNatively(
    formats: BarcodeFormat[],
  ): Promise<string | null> {
    try {
      return await scanNatively(formats);
    } catch {
      toast.error(m.scan_unavailable());
      return null;
    }
  }

  async function scanIsbn() {
    const code = await readNatively([BarcodeFormat.Ean13]);
    if (code === null) return;
    if (isIsbnBarcode(code)) onIsbn(code);
    else toast.error(m.scan_isbn_invalid_code());
  }

  async function scanDisc() {
    if (discScanning) return;
    discScanning = true;
    const code = await readNatively([
      BarcodeFormat.Ean13,
      BarcodeFormat.UpcA,
      BarcodeFormat.Ean8,
    ]);
    discScanning = false;
    if (code === null) return;
    if (isDiscBarcode(code)) discMut.mutate(code);
    else toast.error(m.scan_disc_invalid_code());
  }

  function start(scanned: ScanKind) {
    if (!isNativeScanAvailable()) open = scanned;
    else void (scanned === "disc" ? scanDisc() : scanIsbn());
  }

  return {
    supported,
    start,
    /** What the web's scanner is reading, while it shows. */
    get open() {
      return open;
    },
    close: () => (open = null),
    onDisc: (code: string) => discMut.mutate(code),
    /** The field's button; null where there's nothing to scan with or for. */
    get button() {
      const scanned = kind();
      if (!scanned || !supported || !layout.compact) return null;
      return {
        label: scanned === "disc" ? m.scan_disc_title() : m.scan_isbn_title(),
        disabled: scanned === "disc" && (discScanning || discMut.loading),
        onclick: () => start(scanned),
      };
    },
  };
}
