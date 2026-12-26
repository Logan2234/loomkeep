<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cubicOut } from "svelte/easing";

  // A large figure that counts up to its value, once, when it comes on screen
  // (V2). It may hold more than a number: "3 d 4 h", "1,248", "8.4".
  let { text }: { text: string } = $props();

  const DURATION_MS = 600;
  // Digits with their separators, whichever the locale's.
  const NUMBER = /\d+(?:[\s\u00a0\u202f.,]\d{3})*(?:[.,]\d+)?/g;

  // A date or a time isn't an amount.
  const DATED = /[/:]|\b(?:19|20)\d{2}\b/;

  let box = $state<HTMLElement | null>(null);
  let share = $state(1);

  function at(progress: number): string {
    return text.replace(NUMBER, (written) => {
      const decimals = /[.,](\d{1,2})$/.exec(written)?.[1].length ?? 0;
      const value = Number(written.replace(/\D/g, "")) / 10 ** decimals;
      return formatNumber(value * progress, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    });
  }

  $effect(() => {
    if (
      !box ||
      !isUiV2() ||
      DATED.test(text) ||
      prefersReducedMotion() ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / DURATION_MS);
        share = cubicOut(progress);
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      share = 0;
      frame = requestAnimationFrame(step);
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
</script>

{#if isUiV2()}
  <!-- The value itself holds the room and is what is read out. -->
  <span bind:this={box} class="relative inline-block">
    <span class={share < 1 ? "opacity-0" : ""}>{text}</span>
    {#if share < 1}
      <span class="absolute inset-0 whitespace-nowrap" aria-hidden="true">
        {at(share)}
      </span>
    {/if}
  </span>
{:else}
  {text}
{/if}
