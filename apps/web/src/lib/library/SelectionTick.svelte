<script lang="ts">
  // The round tick a poster wears while selecting, in the V2.
  import { backOut } from "svelte/easing";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade, scale } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";

  let { on, class: cls = "" }: { on: boolean; class?: string } = $props();

  const reduced = prefersReducedMotion();
</script>

<span
  class="grid place-items-center rounded-full transition-colors duration-150 {on
    ? 'bg-btn text-btn-fg'
    : 'bg-black/60 inset-ring-2 inset-ring-white'} {cls}"
  in:fade={{ duration: reduced ? 0 : 120 }}>
  {#if on}
    <span
      in:scale={{
        duration: reduced ? 0 : 240,
        start: 0.3,
        easing: backOut,
      }}>
      <Icon name="check" class="h-3.5 w-3.5" />
    </span>
  {/if}
</span>
