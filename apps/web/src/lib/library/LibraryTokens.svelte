<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { scale } from "svelte/transition";
  import type { FilterToken } from "./library-filter-controls";

  // The panel's filters in use, each removable without opening it.
  let { tokens }: { tokens: FilterToken[] } = $props();

  const reduced = prefersReducedMotion();
</script>

{#each tokens as token (token.key)}
  <button
    type="button"
    class="bg-accent/14 text-accent hover:bg-accent/22 inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full pr-1 pl-3 text-[0.8rem] font-semibold transition-colors"
    aria-label={m.library_remove_filter({ label: token.label })}
    in:scale={{ duration: reduced ? 0 : 160, start: 0.9 }}
    onclick={token.remove}>
    {token.label}
    <span class="grid h-6 w-6 place-items-center">
      <Icon name="x" class="h-3.5 w-3.5" />
    </span>
  </button>
{/each}
