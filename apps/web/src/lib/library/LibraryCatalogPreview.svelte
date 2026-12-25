<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { SavedViewDomain } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";

  // No local match: a live catalogue preview instead of only a link out to
  // /search. `count`, reported by the panel, decides whether we're still
  // waiting, have suggestions, or truly found nothing.
  let {
    domain,
    noun,
    query,
    preview,
    count = $bindable(),
  }: {
    domain: SavedViewDomain;
    noun: string;
    query: string;
    preview?: Snippet<[string, (count: number) => void]>;
    count: number | null;
  } = $props();
</script>

{#if preview}
  {#if count === 0}
    <p class="text-dim py-10 text-center text-sm">
      {m.library_empty_search_catalog({ noun, query })}
    </p>
  {:else if count !== null}
    <p class="text-dim mb-3 text-xs font-semibold tracking-wide uppercase">
      {m.library_catalog_suggestions()}
    </p>
  {/if}
  {@render preview(query, (n) => (count = n))}
  {#if count !== null && count > 0}
    <div class="mt-4 text-center">
      <a
        href={`/app/search?query=${encodeURIComponent(query)}&type=${domain}`}
        class="btn btn-ghost">
        {m.library_catalog_more()}
        <Icon name="chevron-right" class="h-4 w-4" />
      </a>
    </div>
  {/if}
{:else}
  <p class="text-dim py-10 text-center text-sm">
    {m.library_empty_search({ noun, query })}
  </p>
{/if}
