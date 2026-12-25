<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { onDestroy, onMount, type Snippet } from "svelte";

  let {
    onready,
    overlay,
  }: {
    /** Plays the video, which already has the camera's stream, and reads it. */
    onready: (video: HTMLVideoElement) => Promise<void>;
    /** Drawn over the picture once the camera is on. */
    overlay?: Snippet;
  } = $props();

  let video: HTMLVideoElement;
  let stream: MediaStream | undefined;
  let closed = false;
  let status = $state<"starting" | "on" | "denied" | "error">("starting");

  const turnOff = () => stream?.getTracks().forEach((track) => track.stop());

  onMount(async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      // Closed while the permission prompt was open: the camera it just
      // granted goes straight off.
      if (closed) return turnOff();

      video.srcObject = stream;
      await onready(video);
      status = "on";
    } catch (err) {
      turnOff();
      status =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "denied"
          : "error";
    }
  });

  onDestroy(() => {
    closed = true;
    turnOff();
  });
</script>

<div
  class="bg-surface-2 relative aspect-square w-full overflow-hidden rounded-xl">
  <!-- The video must never be visibility:hidden/display:none: qr-scanner
       treats a hidden video at start-up as "hidden on purpose" (a Safari
       workaround for a video-hiding bug) and responds by force-zeroing its
       opacity/width/height via inline styles, which then never recovers. The
       placeholders sit on an opaque background on top of it instead. -->
  <video bind:this={video} class="h-full w-full object-cover" muted playsinline
  ></video>
  {#if status === "on"}
    {@render overlay?.()}
  {:else}
    <div
      class="bg-surface-2 text-dim absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm">
      <Icon
        name="camera"
        class="h-8 w-8 {status === 'starting' ? 'animate-pulse' : ''}" />
      {#if status === "denied"}
        {m.common_camera_denied()}
      {:else if status === "error"}
        {m.common_camera_unavailable()}
      {/if}
    </div>
  {/if}
</div>
