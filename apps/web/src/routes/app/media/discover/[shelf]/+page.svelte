<script lang="ts">
  import type { PageProps } from "./$types";
  import { getDiscover, getDiscoverShelf } from "#lib/api/client.js";
  import type {
    DiscoverItemDto,
    PagedResponseDiscoverItemDto,
  } from "#lib/api/generated/contracts.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { inView } from "#lib/actions/inView.js";
  import { m } from "#lib/paraglide/messages.js";
  import DiscoverCard from "#lib/search/discover/DiscoverCard.svelte";
  import { createMediaQuickAdd } from "#lib/search/discover/media-quick-add.svelte.js";
  import { shelfCopy } from "#lib/search/discover/shelf-copy.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { formatRegion } from "#lib/ui/format.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { Domain } from "@loomkeep/shared/enums";

  let { data }: PageProps = $props();

  // The layout sends a user without video home; nothing is asked meanwhile.
  const videoOn = $derived(isDomainEnabled(Domain.MEDIA));

  const discoverQuery = createApiQuery(() => ({
    key: keys.catalog.discover(),
    fetch: getDiscover,
    enabled: videoOn,
  }));
  const region = $derived(discoverQuery.data?.region ?? null);

  const shelfQuery = createApiInfiniteQuery<
    PagedResponseDiscoverItemDto,
    number,
    DiscoverItemDto
  >(() => ({
    key: keys.catalog.discoverShelfPages(data.shelf),
    fetch: (page) => getDiscoverShelf(data.shelf, page),
    getPageItems: (p) => p.items,
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.length + 1 : undefined,
    enabled: videoOn,
  }));

  // Each service is paged on its own: a title can come back on a later page.
  const items = $derived.by(() => {
    const seen = new Set<string>();
    return shelfQuery.data.filter((item) => {
      const key = `${item.type}:${item.sourceId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  const copy = $derived(shelfCopy(data.shelf, region ?? "US"));
  const quickAdd = createMediaQuickAdd();
</script>

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    back="/app/search"
    backInHistory
    icon="search"
    title={copy.title} />
  <p class="text-dim -mt-2 mb-5 text-sm">{copy.hint}</p>

  {#if shelfQuery.error}
    <Banner variant="error" class="mb-4">{shelfQuery.error}</Banner>
  {:else if shelfQuery.loading}
    <PosterGrid>
      {#each { length: 12 } as _, i (i)}
        <div class="skeleton aspect-2/3 w-full rounded-lg"></div>
      {/each}
    </PosterGrid>
  {:else if items.length === 0}
    <EmptyState art="projector">{m.search_discover_page_empty()}</EmptyState>
  {:else}
    <PosterGrid>
      {#each items as item (`${item.type}:${item.sourceId}`)}
        <DiscoverCard
          {item}
          tracked={quickAdd.isTracked(item)}
          onadd={() => quickAdd.add(item)} />
      {/each}
    </PosterGrid>
    {#if shelfQuery.hasNextPage}
      <div
        use:inView={{
          onEnter: () => shelfQuery.fetchNextPage(),
          rootMargin: "400px",
        }}
        class="h-10">
      </div>
    {/if}
  {/if}

  {#if region}
    <p class="timecode text-dim text-micro mt-6">
      {m.media_watch_attribution({ region: formatRegion(region) })}
    </p>
  {/if}
</div>
