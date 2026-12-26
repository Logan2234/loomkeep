<script lang="ts">
  import type { WorkSearchHitDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "#lib/search/search-selection.svelte.js";
  import SearchSelectMark from "./SearchSelectMark.svelte";
  import { keys } from "#lib/api/keys.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { addWorkToLibrary } from "#lib/chat/work-library.js";
  import Banner from "#lib/ui/Banner.svelte";
  import { workKindLabel } from "#lib/chat/conversation-presentation.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { shelves, statusLabel } from "#lib/search/unified-search.js";
  import { createWorkSearch } from "#lib/search/work-search.svelte.js";
  import type { Domain } from "@loomkeep/shared/enums";
  import { fade, fly } from "svelte/transition";

  // The "Tout" tab: one shelf per domain, a few works each, in the user's
  // domain order. A domain's own tab keeps its cards and filters.
  let {
    query,
    order,
    onseeall,
    onSettled,
  }: {
    query: string;
    order: Domain[];
    onseeall: (domain: Domain) => void;
    /** Once the catalogues answered: how many works were found. */
    onSettled?: (count: number) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const search = createWorkSearch(() => query);
  const list = $derived(
    search.enabled ? shelves(order, search.answer, search.settled) : [],
  );

  $effect(() => {
    if (search.enabled && search.settled) {
      onSettled?.(search.answer?.items.length ?? 0);
    }
  });

  const selection = getSearchSelection();

  const addMut = createApiMutation(() => ({
    mutate: (hit: WorkSearchHitDto) => addWorkToLibrary(hit),
    invalidates: invalidate.all(
      invalidate.shown(keys.search.all()),
      invalidate.library(),
    ),
    errorToast: true,
  }));
</script>

{#if !search.enabled}
  <EmptyState art="search">{m.search_all_hint()}</EmptyState>
{:else if search.error}
  <Banner variant="error">{search.error}</Banner>
{:else if list.length === 0 && search.settled}
  <EmptyState art="search" title={m.common_no_results()} />
{:else}
  <div class="grid gap-x-10 gap-y-7 md:grid-cols-2">
    {#each list as shelf (shelf.domain)}
      <section
        aria-labelledby="shelf-{shelf.domain}"
        class="flex min-w-0 flex-col gap-1.5"
        in:fade={{ duration: reduced ? 0 : 180 }}>
        <header class="flex items-center gap-2 px-2">
          <span
            class="h-2 w-2 shrink-0 rounded-full"
            style:background={DOMAINS[shelf.domain].accent}></span>
          <h2 id="shelf-{shelf.domain}" class="font-display font-bold">
            {DOMAINS[shelf.domain].label}
          </h2>
          {#if shelf.state === "results"}
            <button
              type="button"
              class="text-accent hover:text-accent/80 ml-auto inline-flex items-center gap-1 text-sm font-semibold transition-colors"
              onclick={() => onseeall(shelf.domain)}>
              {m.search_see_all()}
              <Icon name="arrow-right" class="h-3.5 w-3.5" />
            </button>
          {/if}
        </header>

        {#if shelf.state === "results"}
          <ul class="flex flex-col" use:longpress={pressToSelect(selection)}>
            {#each shelf.hits as hit (hit.href)}
              {@const status = statusLabel(hit)}
              <li
                in:fly={{ y: 6, duration: reduced ? 0 : 200 }}
                data-search-work={hit.href}
                data-tracked={hit.status ? "" : undefined}
                class="relative grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-[background-color,opacity] duration-150 {selection?.has(
                  hit.href,
                )
                  ? 'bg-accent/10 ring-accent ring-2'
                  : ''} {selection?.active && hit.status
                  ? 'opacity-40'
                  : 'hover:bg-surface-2'}">
                <a
                  href={hit.href}
                  use:selectableWork={{
                    selection,
                    href: hit.href,
                    tracked: !!hit.status,
                  }}
                  class="absolute inset-0 rounded-xl"
                  aria-label={hit.title}></a>
                <span class="overflow-hidden rounded-md">
                  <Poster
                    src={hit.imageUrl}
                    title={hit.title}
                    alt=""
                    caption={false}
                    adult={hit.isAdult} />
                </span>
                <span class="min-w-0">
                  <span class="block truncate font-semibold">{hit.title}</span>
                  <span class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span class="timecode text-xs">
                      {workKindLabel(hit.kind)}{hit.year
                        ? ` · ${hit.year}`
                        : ""}
                    </span>
                    {#if status}
                      <span
                        class="bg-accent/15 text-accent rounded-full px-2 py-0.5 text-[0.68rem] font-bold">
                        {status}
                      </span>
                    {/if}
                  </span>
                </span>
                {#if hit.status}
                  <span
                    role="img"
                    title={m.search_result_already_added()}
                    aria-label={m.search_result_already_added()}
                    class="bg-accent text-accent-fg relative z-10 grid h-8 w-8 place-items-center rounded-full">
                    <Icon name="check" class="h-4 w-4" />
                  </span>
                {:else if selection?.active}
                  <SearchSelectMark
                    on={selection.has(hit.href)}
                    overArtwork={false}
                    class="relative" />
                {:else}
                  <button
                    type="button"
                    title={m.search_result_add()}
                    aria-label={m.search_result_add()}
                    class="border-border text-dim hover:border-accent hover:bg-accent hover:text-accent-fg relative z-10 grid h-8 w-8 place-items-center rounded-full border transition-colors duration-150"
                    onclick={() => addMut.mutate(hit)}>
                    <Icon name="plus" class="h-4 w-4" />
                  </button>
                {/if}
              </li>
            {/each}
          </ul>
        {:else if shelf.state === "loading"}
          <div class="flex flex-col gap-1.5" aria-busy="true">
            <div class="skeleton h-14 rounded-xl"></div>
            <div class="skeleton h-14 rounded-xl"></div>
          </div>
        {:else}
          <p class="text-dim px-2 text-sm">{m.search_catalog_unavailable()}</p>
        {/if}
      </section>
    {/each}
  </div>
{/if}
