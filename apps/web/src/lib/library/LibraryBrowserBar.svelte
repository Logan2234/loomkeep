<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { FilterToken } from "./library-filter-controls";
  import type { LibraryFilters } from "./library-filters.svelte";
  import LibraryFiltersButton from "./LibraryFiltersButton.svelte";
  import LibraryTokens from "./LibraryTokens.svelte";

  // V1: a library's sticky toolbar. The V2 has LibraryToolbar.
  let {
    filters,
    alwaysShown,
    pickToShow,
    tokens,
    sorts,
    searchOpen,
    onSearch,
    filtersOpen,
    onFilters,
  }: {
    filters: LibraryFilters;
    alwaysShown: SelectOption[];
    pickToShow: SelectOption[];
    tokens: FilterToken[];
    sorts: SelectOption[];
    searchOpen: boolean;
    onSearch: () => void;
    filtersOpen: boolean;
    onFilters: () => void;
  } = $props();

  const sortLabel = $derived(
    sorts.find((option) => option.value === filters.sort)?.label ??
      filters.sort,
  );
</script>

{#snippet statusPill(option: SelectOption)}
  {@const on = filters.statuses.includes(option.value)}
  <button
    type="button"
    class="chip shrink-0"
    class:chip-on={on}
    aria-pressed={on}
    onclick={() => filters.toggleStatus(option.value)}>
    {option.label}
  </button>
{/snippet}

<!-- Under the phone's compact title bar once the header scrolls away. -->
<div
  class="bg-bg sticky z-20 -mx-5 px-5 py-2 md:-mx-8 md:px-8"
  style:top={layout.compact ? "calc(env(safe-area-inset-top) + 3rem)" : "0px"}>
  <div class="flex items-center gap-2">
    <div
      class="flex min-w-0 flex-1 gap-2 {layout.compact
        ? 'no-scrollbar -my-1 overflow-x-auto py-1'
        : 'flex-wrap items-center'}">
      <div
        class="flex shrink-0 gap-2"
        role="group"
        aria-label={m.common_status()}>
        {#each alwaysShown as option (option.value)}
          {@render statusPill(option)}
        {/each}
        {#if pickToShow.length > 0}
          <!-- Left: what the list shows unpicked. Right: what only
             shows once picked (finished, dropped). -->
          <span
            class="bg-border mx-0.5 w-px shrink-0 self-stretch"
            aria-hidden="true"></span>
          {#each pickToShow as option (option.value)}
            {@render statusPill(option)}
          {/each}
        {/if}
      </div>
      {#if !layout.compact && tokens.length > 0}
        <span class="bg-border mx-1 h-5 w-px shrink-0" aria-hidden="true"
        ></span>
        <LibraryTokens {tokens} />
      {/if}
    </div>
    {#if layout.compact}
      <button
        type="button"
        class="btn-icon h-9 w-9 rounded-full {searchOpen
          ? 'bg-accent/14 text-accent hover:bg-accent/22 hover:text-accent'
          : ''}"
        aria-label={m.library_filter_placeholder()}
        aria-pressed={searchOpen}
        onclick={onSearch}>
        <Icon name="search" class="h-5 w-5" />
      </button>
    {/if}
    <LibraryFiltersButton
      count={filters.panelCount}
      expanded={filtersOpen}
      onclick={onFilters} />
  </div>
  {#if layout.compact && tokens.length > 0}
    <div class="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
      <LibraryTokens {tokens} />
    </div>
  {/if}
</div>

{#if layout.compact}
  <div class="mb-3"></div>
{:else}
  <button
    type="button"
    class="timecode hover:text-fg mt-1 mb-4 text-xs transition-colors"
    onclick={onFilters}>
    {m.library_sorted_by({ sort: sortLabel.toLowerCase() })}
    {filters.reversed ? "↑" : "↓"}
  </button>
{/if}
