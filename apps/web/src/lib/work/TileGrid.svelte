<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import type { Snippet } from "svelte";

  // As many works a row as the space takes, on a V2 page.
  let {
    children,
    loading = 0,
    square = false,
  }: {
    children?: Snippet;
    /** Placeholders drawn after the works while more are asked. */
    loading?: number;
    square?: boolean;
  } = $props();
</script>

<div
  class="grid grid-cols-3 gap-x-3.5 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(var(--tile-min,7rem),1fr))] sm:gap-x-4.5 sm:gap-y-7"
  aria-busy={loading > 0}>
  {@render children?.()}
  {#if loading > 0}
    <span class="sr-only" role="status">{m.common_loading()}</span>
    {#each { length: loading } as _, i (i)}
      <div aria-hidden="true">
        <div
          class="skeleton rounded-xl {square ? 'aspect-square' : 'aspect-2/3'}">
        </div>
        <div class="skeleton mt-2.5 h-3 w-4/5 rounded"></div>
        <div class="skeleton mt-2 h-3 w-1/2 rounded"></div>
      </div>
    {/each}
  {/if}
</div>
