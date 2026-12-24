<script lang="ts">
  import CameraFrame from "#lib/ui/CameraFrame.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  // In-app QR scanner: reads someone's profile QR (see ShareProfileModal)
  // straight off their screen and jumps to it — no need to leave the app to
  // let a camera app open the URL. Only ever mounted on mobile (the trigger
  // button that opens this is hidden on desktop), since it's meant for
  // "point your phone at their phone", not a webcam use case.
  import { goto } from "$app/navigation";
  import QrScanner from "qr-scanner";
  import WorkerPath from "qr-scanner/qr-scanner-worker.min.js?url";
  import { onDestroy, tick } from "svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { profileUsernameFromQr } from "#lib/share/scan-codes.js";
  import Modal from "../ui/Modal.svelte";

  QrScanner.WORKER_PATH = WorkerPath;

  let { onclose }: { onclose: () => void } = $props();

  let scanner: QrScanner | undefined;
  let notice = $state("");

  async function onDecode(result: QrScanner.ScanResult) {
    const username = profileUsernameFromQr(result.data, location.origin);
    if (!username) {
      notice = m.scan_profile_invalid_code();
      return;
    }
    notice = "";
    // Stop the camera and let the modal actually unmount (`onclose` just
    // flips a flag in the parent — without waiting a tick, `goto()` could
    // start the same-route navigation to /app/u/[username] before Svelte has
    // applied that DOM removal, leaving the drawer/dialog visibly stuck).
    await scanner?.stop();
    scanner?.destroy();
    onclose();
    await tick();
    await goto(profilePath(username));
  }

  async function scan(video: HTMLVideoElement) {
    scanner = new QrScanner(video, onDecode, {
      preferredCamera: "environment",
      highlightScanRegion: true,
      maxScansPerSecond: 5,
    });
    await scanner.start();
  }

  onDestroy(() => {
    scanner?.stop();
    scanner?.destroy();
  });
</script>

<Modal title={m.scan_profile_title()} {onclose}>
  <div class="flex flex-col items-center gap-3">
    <CameraFrame onready={scan} />

    <p class="text-dim max-w-xs text-center text-sm">
      {m.scan_profile_hint()}
    </p>

    {#if notice}
      <p class="text-danger text-center text-sm">{notice}</p>
    {/if}
  </div>
</Modal>
