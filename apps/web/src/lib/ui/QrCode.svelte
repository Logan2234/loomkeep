<script lang="ts">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";

  let {
    text,
    class: className = "h-56 w-56",
  }: {
    /** What the code carries; a placeholder holds its place while empty. */
    text: string;
    class?: string;
  } = $props();

  const reduced = prefersReducedMotion();
  let svg = $state("");

  $effect(() => {
    const target = text;
    svg = "";
    if (!target) return;
    let cancelled = false;

    void (async () => {
      // Loaded on demand: few visits ever show a code.
      const { default: QRCode } = await import("qrcode");
      const code = await QRCode.toString(target, {
        type: "svg",
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      });
      if (!cancelled) svg = code;
    })();

    return () => {
      cancelled = true;
    };
  });
</script>

<!-- White backing in both themes: the code needs the contrast to be scanned. -->
<div class="qr-frame rounded-xl bg-white p-3 {className}">
  {#if svg}
    <div class="h-full w-full" in:fade={{ duration: reduced ? 0 : 150 }}>
      <!-- svg is qrcode's own generated markup, not user input -->
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      {@html svg}
    </div>
  {:else}
    <div
      class="h-full w-full rounded-lg bg-black/5 {reduced
        ? ''
        : 'animate-pulse'}">
    </div>
  {/if}
</div>

<style>
  /* qrcode's SVG output has no intrinsic size beyond its viewBox. */
  .qr-frame :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
