<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";

  interface Page {
    label: string;
    go: () => void;
  }

  // At the foot of a tab's episodes: the tabs on either side.
  let { before, after }: { before?: Page; after?: Page } = $props();

  const button =
    "border-border bg-surface hover:bg-surface-2 v2:border-transparent v2:bg-transparent v2:px-0 v2:hover:bg-transparent v2:hover:text-accent min-w-0 flex-1 rounded-xl border px-3 py-2 transition-colors duration-150";
</script>

{#if before || after}
  <nav class="mb-4 flex gap-2">
    {#if before}
      <button type="button" class="{button} text-left" onclick={before.go}>
        <span class="text-dim block text-xs">
          ‹ {m.common_previous()}
        </span>
        <span class="block truncate text-sm font-semibold">
          {before.label}
        </span>
      </button>
    {:else}
      <span class="flex-1" aria-hidden="true"></span>
    {/if}
    {#if after}
      <button type="button" class="{button} text-right" onclick={after.go}>
        <span class="text-dim block text-xs">
          {m.common_next()} ›
        </span>
        <span class="block truncate text-sm font-semibold">
          {after.label}
        </span>
      </button>
    {:else}
      <span class="flex-1" aria-hidden="true"></span>
    {/if}
  </nav>
{/if}
