<script lang="ts" generics="T">
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import type { LibrarySelectionState } from "./library-selection.svelte";

  // V1: above the list in selection mode, what's picked and what can be next.
  // The V2 has it on its bar (`selection.selectAll`).
  let {
    selection,
    total,
  }: { selection: LibrarySelectionState<T>; total: number } = $props();

  const reduced = prefersReducedMotion();
</script>

<div
  transition:slide={{ duration: reduced ? 0 : 180 }}
  class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm {selection.allMatching ||
  selection.moreMatching
    ? 'bg-accent/10 justify-center rounded-xl px-4 py-2.5'
    : 'text-dim'}">
  {#if selection.allMatching}
    <span>{m.library_selected_matching({ count: total })}</span>
    <button type="button" class="link-accent" onclick={() => selection.clear()}>
      {m.library_clear_selection()}
    </button>
  {:else if selection.moreMatching}
    <span>{m.library_selected_loaded({ count: selection.shown.length })}</span>
    <button
      type="button"
      class="link-accent"
      onclick={() => (selection.allMatching = true)}>
      {m.library_select_matching({ count: total })}
    </button>
  {:else}
    <span>{m.library_select_hint()}</span>
    {#if selection.allLoaded}
      <button
        type="button"
        class="link-accent"
        onclick={() => selection.clear()}>
        {m.library_clear_selection()}
      </button>
    {:else}
      <button
        type="button"
        class="link-accent"
        onclick={() => selection.selectLoaded()}>
        {m.common_select_all()}
      </button>
    {/if}
    <button type="button" class="link-accent" onclick={() => selection.exit()}>
      {m.common_cancel()}
    </button>
  {/if}
</div>
