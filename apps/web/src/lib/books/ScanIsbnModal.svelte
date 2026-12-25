<script lang="ts">
  // In-app ISBN barcode scanner for the books search bar's "Par ISBN" mode.
  // Same "point your phone at it" idea as ScanProfileModal, but a book's back
  // cover carries an EAN-13 barcode, not a QR code — the `qr-scanner` package
  // used there is QR-only (jsQR-based), so this reads frames itself via the
  // native Shape Detection API instead of pulling in a second, heavier
  // barcode library. Only ever mounted on mobile with `BarcodeDetector`
  // support (the trigger button feature-detects and hides itself otherwise).
  import CameraFrame from "#lib/ui/CameraFrame.svelte";
  import { onDestroy } from "svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isIsbnBarcode } from "#lib/share/scan-codes.js";
  import Modal from "../ui/Modal.svelte";

  // Also a disc's barcode (MUS-70): the code it takes and its texts are
  // the caller's, an ISBN's by default.
  let {
    onclose,
    ondetect,
    onmanual,
    accept = isIsbnBarcode,
    formats = ["ean_13"],
    title = m.scan_isbn_title(),
    hint = m.scan_isbn_hint(),
  }: {
    onclose: () => void;
    ondetect: (code: string) => void;
    /** Leaves the camera to type the code. */
    onmanual?: () => void;
    accept?: (code: string) => boolean;
    formats?: string[];
    title?: string;
    hint?: string;
  } = $props();

  let frameHandle: number | undefined;
  let stopped = false;

  async function scanFrame(detector: BarcodeDetector, video: HTMLVideoElement) {
    if (stopped) return;
    let isbn: string | undefined;
    try {
      const codes = await detector.detect(video);
      isbn = codes.map((c) => c.rawValue).find(accept);
    } catch {
      // Transient decode failures happen between frames (motion blur, no
      // code in view) — just keep scanning rather than surfacing an error.
    }
    // Closed while this frame was decoding: what it read goes nowhere.
    if (stopped) return;
    if (isbn) {
      stop();
      onclose();
      ondetect(isbn);
      return;
    }
    frameHandle = requestAnimationFrame(() => scanFrame(detector, video));
  }

  function stop() {
    stopped = true;
    if (frameHandle !== undefined) cancelAnimationFrame(frameHandle);
  }

  async function scan(video: HTMLVideoElement) {
    await video.play();
    void scanFrame(new BarcodeDetector({ formats }), video);
  }

  onDestroy(stop);
</script>

<Modal {title} {onclose}>
  <div class="flex flex-col items-center gap-3">
    <CameraFrame onready={scan}>
      {#snippet overlay()}
        <!-- The barcode of a back cover: wide and short. -->
        <div
          class="border-btn pointer-events-none absolute inset-x-[12%] top-[32%] h-[36%] rounded-2xl border-3 shadow-[0_0_0_100vmax_rgb(8_9_12/0.5)]"
          aria-hidden="true">
        </div>
      {/snippet}
    </CameraFrame>

    <p class="text-dim max-w-xs text-center text-sm">
      {hint}
    </p>
    {#if onmanual}
      <button type="button" class="btn btn-ghost" onclick={onmanual}>
        {m.scan_isbn_manual()}
      </button>
    {/if}
  </div>
</Modal>
