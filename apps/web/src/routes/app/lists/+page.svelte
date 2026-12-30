<script lang="ts">
  import { listComparator } from "#lib/lists/list-sort.js";

  import { getEditableLists } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ListFormModal from "#lib/lists/ListFormModal.svelte";
  import { removedListIds } from "#lib/lists/removed-lists.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";

  import EmptyState from "#lib/ui/EmptyState.svelte";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import ListCard from "./components/ListCard.svelte";
  import ListFilters from "./components/ListFilters.svelte";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  const SORT_OPTIONS = [
    { label: m.lists_sort_updated(), value: "updatedAt" },
    { label: m.lists_sort_created(), value: "createdAt" },
    { label: m.lists_sort_count(), value: "itemCount" },
    { label: m.common_name(), value: "title" },
  ];
  type SortKey = "updatedAt" | "createdAt" | "itemCount" | "title";

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const lists = $derived(
    (listsQuery.data ?? []).filter((list) => !removedListIds.has(list.id)),
  );
  const loading = $derived(listsQuery.loading);
  let creating = $state(false);

  let query = $state("");
  let kindFilter = $state<string[]>([]);
  let visibilityFilter = $state<string[]>([]);
  let sort = $state<SortKey>("updatedAt");

  const queryClient = useQueryClient();

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    let out = lists;
    if (q) out = out.filter((l) => l.title.toLowerCase().includes(q));
    if (kindFilter.length > 0)
      out = out.filter((l) => kindFilter.includes(l.kind));
    if (visibilityFilter.length > 0)
      out = out.filter((l) => visibilityFilter.includes(l.visibility));

    return [...out].sort(listComparator(sort));
  });

  function handleCreated() {
    void queryClient.invalidateQueries({ queryKey: keys.lists.editable() });
  }

  const reduced = prefersReducedMotion();
</script>

{#snippet createButton()}
  <button
    type="button"
    class="btn btn-primary shrink-0"
    onclick={() => (creating = true)}>
    <Icon name="plus" class="h-4.5 w-4.5" />
    <!-- Beside the page's title, the smallest phones only have room for the
         plus. -->
    <span class={lists.length > 0 ? "max-[359px]:sr-only" : ""}>
      {m.lists_create_button()}
    </span>
  </button>
{/snippet}

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-8">
  <PageHeader
    icon="list"
    back="/app/profile"
    backInHistory
    title={m.lists_title()}
    actions={lists.length > 0 ? createButton : undefined} />

  {#if loading}
    <div class="mt-18 grid gap-x-9 gap-y-11 sm:grid-cols-2 lg:grid-cols-3">
      {#each { length: 6 } as _, i (i)}
        <div>
          <div class="skeleton h-44 w-52 rounded-xl"></div>
          <div class="skeleton mt-4 h-5 w-40 rounded"></div>
          <div class="skeleton mt-2 h-4 w-28 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if lists.length === 0}
    <EmptyState art="list" title={m.lists_none_yet()}>
      <div class="mt-4">{@render createButton()}</div>
    </EmptyState>
  {:else}
    <div class="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3">
      <div class="flex min-w-0 max-md:w-full md:flex-1">
        <LibrarySearchField
          value={query}
          oninput={(next) => (query = next)}
          placeholder={m.lists_search_placeholder()}
          shortcut={false} />
      </div>
      <span class="text-dim text-sm md:ml-auto">
        <Combobox
          inline
          label={m.common_sort()}
          options={SORT_OPTIONS}
          values={[sort]}
          onChange={([next]) => (sort = (next as SortKey) ?? sort)} />
      </span>
      <span class="max-md:ml-auto">
        <ListFilters
          bind:kinds={kindFilter}
          bind:visibilities={visibilityFilter} />
      </span>
    </div>
    <div class="lists-grid grid gap-x-9 gap-y-11">
      {#each filtered as list (list.id)}
        <div
          class="min-w-0"
          animate:flip={{ duration: reduced ? 0 : 250 }}
          in:fade|global={{ duration: reduced ? 0 : 150 }}
          out:fade={{ duration: reduced ? 0 : 100 }}>
          <ListCard {list} />
        </div>
      {/each}
    </div>
    {#if filtered.length === 0}
      <p class="text-dim mt-8 text-center">{m.lists_empty_filter()}</p>
    {/if}
  {/if}
</div>

{#if creating}
  <ListFormModal
    defaultVisibility={auth.user?.defaultListVisibility ?? "PRIVATE"}
    onClose={() => (creating = false)}
    onSaved={handleCreated} />
{/if}

<style>
  /* As many as fit without a fan of covers running into the next one: three at
     most, one beside a tablet's pinned sidebar. */
  .lists-grid {
    grid-template-columns: repeat(
      auto-fill,
      minmax(min(100%, max(17rem, calc((100% - 72px) / 3 - 0.5px))), 1fr)
    );
  }
</style>
