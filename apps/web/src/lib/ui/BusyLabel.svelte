<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";

  // What a button says while it works. In the V2 it keeps its width: three dots
  // take the place of its words, then a tick where the button stays on screen.
  let {
    busy,
    busyLabel,
    done = false,
    children,
  }: {
    busy: boolean;
    busyLabel: string;
    /** It worked, and the button is still there to say so. */
    done?: boolean;
    children: Snippet;
  } = $props();

  const TICK_MS = 1100;
  let ticked = $state(false);
  let was = false;

  $effect(() => {
    const finished = was && !busy && done;
    was = busy;
    if (!finished) return;
    ticked = true;
    const timer = setTimeout(() => (ticked = false), TICK_MS);
    return () => clearTimeout(timer);
  });
</script>

{#if isUiV2()}
  <span class="busy-label relative inline-grid" class:is-busy={busy}>
    <span
      class="inline-flex items-center justify-center gap-2 transition-[opacity,translate] duration-150 motion-reduce:transition-none {busy ||
      ticked
        ? '-translate-y-1.5 opacity-0'
        : ''}"
      aria-hidden={busy || undefined}>
      {@render children()}
    </span>
    {#if busy}
      <span class="sr-only">{busyLabel}</span>
      <span
        class="absolute inset-0 flex items-center justify-center gap-1.5"
        aria-hidden="true">
        <i class="busy-dot"></i><i class="busy-dot"></i><i class="busy-dot"></i>
      </span>
    {:else if ticked}
      <span class="absolute inset-0 grid place-items-center">
        <Icon name="check" class="draw-in h-5 w-5" />
      </span>
    {/if}
  </span>
{:else if busy}
  {busyLabel}
{:else}
  {@render children()}
{/if}
