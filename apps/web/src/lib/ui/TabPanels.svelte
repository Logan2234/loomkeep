<script lang="ts" generics="T extends string">
  // The content side of Tabs: cross-fades from one tab's content to the next.
  // Both panels share one grid cell while they fade, so the page doesn't jump
  // by the outgoing panel's height. On a phone Tabs slides it instead: both
  // panels already show the new content, so that fade would read as a blink.
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Snippet } from "svelte";
  import { fade } from "svelte/transition";

  let {
    current,
    idPrefix,
    children,
  }: {
    current: T;
    /** Same as the Tabs' — ties the panel back to its tab. */
    idPrefix?: string;
    children: Snippet;
  } = $props();

  const still = $derived(prefersReducedMotion() || layout.compact);
</script>

<div class="grid">
  {#key current}
    <div
      class="col-start-1 row-start-1 min-w-0"
      role={idPrefix ? "tabpanel" : undefined}
      id={idPrefix ? `${idPrefix}-${current}-panel` : undefined}
      aria-labelledby={idPrefix ? `${idPrefix}-${current}-tab` : undefined}
      in:fade={{ duration: still ? 0 : 200 }}
      out:fade={{ duration: still ? 0 : 150 }}>
      {@render children()}
    </div>
  {/key}
</div>
