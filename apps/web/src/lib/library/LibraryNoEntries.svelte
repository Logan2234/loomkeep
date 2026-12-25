<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import type { EmptyArtName } from "#lib/ui/EmptyArt.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { STARTER_DOMAINS } from "@loomkeep/shared/catalog";
  import type { SavedViewDomain } from "@loomkeep/shared/contracts";
  import { fade } from "svelte/transition";

  // A library with nothing to list: empty, all done, or filtered to nothing.
  let {
    domain,
    noun,
    query,
    reason,
    onClearFilters,
  }: {
    domain: SavedViewDomain;
    noun: string;
    query: string;
    /** `done`: all of it is in statuses the page leaves out unpicked. */
    reason: "empty" | "done" | "filtered";
    onClearFilters: () => void;
  } = $props();

  const DOMAIN_ART: Record<SavedViewDomain, EmptyArtName> = {
    MEDIA: "tv",
    GAMES: "controller",
    BOOKS: "book",
    MUSIC: "vinyl",
    PODCASTS: "chat",
  };

  const reduced = prefersReducedMotion();
  const libraryEmpty = $derived(reason === "empty");
</script>

<div in:fade|global={{ duration: reduced ? 0 : 150 }}>
  <EmptyState
    art={libraryEmpty ? DOMAIN_ART[domain] : undefined}
    title={libraryEmpty ? m.library_empty_domain({ noun }) : undefined}>
    {#if libraryEmpty}
      <div class="mt-4 flex flex-wrap justify-center gap-2">
        <a href={`/app/search?type=${domain}`} class="btn btn-primary">
          <Icon name="search" class="h-4 w-4" />
          {domain === "MUSIC"
            ? m.library_search_album()
            : m.library_search_noun({ noun })}
        </a>
        <a href="/app/settings/import" class="btn btn-ghost">
          {m.library_empty_import()}
        </a>
        {#if (STARTER_DOMAINS as readonly string[]).includes(domain)}
          <a href={`/app/starter?domain=${domain}`} class="btn btn-ghost">
            {m.starter_entry_action()}
          </a>
        {/if}
      </div>
    {:else if reason === "done"}
      <!-- Everything here is done: nothing to clear, only pills to pick. -->
      <p>{m.library_empty_unpicked()}</p>
    {:else}
      <p>
        {#if query}
          {m.library_empty_filters_query({ noun, query })}
        {:else}
          {m.library_empty_filters({ noun })}
        {/if}
      </p>
      <button class="btn btn-ghost mt-4" onclick={onClearFilters}>
        {m.common_clear_filters()}
      </button>
    {/if}
  </EmptyState>
</div>
