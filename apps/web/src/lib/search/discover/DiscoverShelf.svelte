<script lang="ts">
  import { getDiscoverShelf, type DiscoverShelf } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Carousel from "#lib/ui/Carousel.svelte";
  import DiscoverCard from "./DiscoverCard.svelte";
  import type { createMediaQuickAdd } from "./media-quick-add.svelte.js";
  import { shelfCopy } from "./shelf-copy.js";

  let {
    shelf,
    region,
    quickAdd,
  }: {
    shelf: DiscoverShelf;
    region: string;
    quickAdd: ReturnType<typeof createMediaQuickAdd>;
  } = $props();

  const query = createApiQuery(() => ({
    key: keys.catalog.discoverShelf(shelf),
    fetch: () => getDiscoverShelf(shelf),
  }));
  // A merged page of several services can run to 40 titles: the rest is
  // behind "see all".
  const SHELF_SIZE = 20;
  const items = $derived((query.data?.items ?? []).slice(0, SHELF_SIZE));
  const copy = $derived(shelfCopy(shelf, region));
</script>

<!-- A shelf TMDB left empty is left out rather than shown bare. -->
{#if query.loading || query.error || items.length > 0}
  <section aria-labelledby="discover-{shelf}">
    <div class="flex items-baseline justify-between gap-3">
      <h2
        id="discover-{shelf}"
        class="font-display v2:text-xl text-lg font-bold">
        {copy.title}
      </h2>
      {#if items.length > 0}
        <a
          href="/app/media/discover/{shelf}"
          class="shrink-0 {isUiV2()
            ? 'link-accent'
            : 'text-accent text-sm font-semibold'}">
          {isUiV2() ? m.common_view_all() : m.search_see_all()}
        </a>
      {/if}
    </div>
    <p class="text-dim mb-1 text-sm">{copy.hint}</p>

    {#if query.error}
      <p class="text-danger text-sm">{query.error}</p>
    {:else if query.loading}
      <div class="flex gap-4 overflow-hidden pt-2" aria-busy="true">
        {#each { length: 6 } as _, i (i)}
          <div class="skeleton aspect-2/3 w-28 shrink-0 rounded-lg sm:w-32">
          </div>
        {/each}
      </div>
    {:else}
      <Carousel
        {items}
        keyOf={(item) => `${item.type}:${item.sourceId}`}
        label={copy.title}>
        {#snippet card(item)}
          <DiscoverCard
            {item}
            class="w-28 sm:w-32"
            status={quickAdd.statusOf(item)}
            onadd={() => quickAdd.add(item)} />
        {/snippet}
      </Carousel>
    {/if}
  </section>
{/if}
