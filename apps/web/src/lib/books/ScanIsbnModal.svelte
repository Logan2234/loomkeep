<script lang="ts">
  // In-app ISBN barcode scanner for the books search bar's "Par ISBN" mode.
  // Same "point your phone at it" idea as ScanProfileModal, but a book's back
  // cover carries an EAN-13 barcode, not a QR code — the `qr-scanner` package
  // used there is QR-only (jsQR-based), so this reads frames itself via the
  // native Shape Detection API instead of pulling in a second, heavier
  // barcode library. Only ever mounted on mobile with `BarcodeDetector`
  // support (the trigger button feature-detects and hides itself otherwise).
  import { onDestroy, onMount } from "svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isIsbnBarcode } from "#lib/share/scan-codes.js";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";

  // Also a disc's barcode (MUS-70): the code it takes and its texts are
  // the caller's, an ISBN's by default.
  let {
    onclose,
    ondetect,
    accept = isIsbnBarcode,
    formats = ["ean_13"],
    title = m.scan_isbn_title(),
    hint = m.scan_isbn_hint(),
  }: {
    onclose: () => void;
    ondetect: (code: string) => void;
    accept?: (code: string) => boolean;
    formats?: string[];
    title?: string;
    hint?: string;
  } = $props();

  let videoEl: HTMLVideoElement | undefined = $state();
  let status = $state<"starting" | "scanning" | "denied" | "error">("starting");
  let stream: MediaStream | undefined;
  let frameHandle: number | undefined;
  let stopped = false;

  async function scanFrame(detector: BarcodeDetector) {
    if (stopped || !videoEl) return;
    let isbn: string | undefined;
    try {
      const codes = await detector.detect(videoEl);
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
    frameHandle = requestAnimationFrame(() => scanFrame(detector));
  }

  function stop() {
    stopped = true;
    if (frameHandle !== undefined) cancelAnimationFrame(frameHandle);
    stream?.getTracks().forEach((track) => track.stop());
  }

  onMount(async () => {
    if (!videoEl) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      // Closed while the permission prompt was open: the camera it just
      // granted goes straight off.
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      videoEl.srcObject = stream;
      await videoEl.play();
      status = "scanning";
      void scanFrame(new BarcodeDetector({ formats }));
    } catch {
      status = "denied";
    }
  });

  onDestroy(stop);
</script>

<Modal {title} {onclose}>
  <div class="flex flex-col items-center gap-3">
    <div
      class="bg-surface-2 relative aspect-square w-full overflow-hidden rounded-xl">
      <!-- See ScanProfileModal for why the video must never be hidden via
           visibility/display — Safari force-zeroes it permanently otherwise. -->
      <video
        bind:this={videoEl}
        class="h-full w-full object-cover"
        muted
        playsinline></video>
      {#if status === "starting"}
        <div
          class="bg-surface-2 text-dim absolute inset-0 flex items-center justify-center">
          <Icon name="camera" class="h-8 w-8 animate-pulse" />
        </div>
      {:else if status === "denied"}
        <div
          class="bg-surface-2 text-dim absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm">
          <Icon name="camera" class="h-8 w-8" />
          {m.common_camera_unavailable()}
        </div>
      {/if}
    </div>

    <p class="text-dim max-w-xs text-center text-sm">
      {hint}
    </p>
  </div>
</Modal>
