<script lang="ts">
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { LibraryPosterSize, LibraryViewMode } from "./library-view";

  // Entries still loading, in the mode they will show in.
  let {
    mode,
    count,
    posterSize,
  }: {
    mode: LibraryViewMode;
    count: number;
    posterSize: LibraryPosterSize;
  } = $props();
</script>

{#if mode === "cards"}
  <PosterGridSkeleton {count} size={posterSize} />
{:else}
  <div role="status" aria-busy="true">
    <span class="sr-only">{m.common_loading()}</span>
    {#if mode === "wall"}
      <div
        aria-hidden="true"
        class="grid grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2 lg:grid-cols-8">
        {#each { length: count * 2 } as _, i (i)}
          <div class="skeleton aspect-2/3 rounded-lg"></div>
        {/each}
      </div>
    {:else}
      <div
        aria-hidden="true"
        class="border-border divide-border divide-y overflow-hidden rounded-xl border">
        {#each { length: count } as _, i (i)}
          <div class="flex items-center gap-3 px-3 py-2.5">
            {#if mode === "table"}
              <div class="skeleton h-12 w-8 rounded"></div>
            {/if}
            <div class="flex flex-1 flex-col gap-2">
              <div class="skeleton h-3.5 w-2/5 rounded"></div>
              <div class="skeleton h-3 w-1/4 rounded"></div>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/if}
