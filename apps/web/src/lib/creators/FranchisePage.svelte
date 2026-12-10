<script lang="ts">
  // A game franchise's page: its name, then every game of it that has a page
  // of its own, 20 at a time, with the viewer's status. One grid, no grouping:
  // IGDB's sub-series ("collections") are too uneven to group by.
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import { getFranchisePage, getFranchiseWorks } from "#lib/api/client.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { inView } from "#lib/actions/inView.js";
  import CreatorWorkCard from "#lib/creators/CreatorWorkCard.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type {
    CreatorSource,
    PagedResult,
    StudioWorkOrder,
  } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  let { source, id }: { source: CreatorSource; id: string } = $props();

  const ORDER_OPTIONS = [
    { label: m.creator_order_known(), value: "known" },
    { label: m.creator_order_newest(), value: "newest" },
    { label: m.creator_order_oldest(), value: "oldest" },
  ];
  const reduced = prefersReducedMotion();
  let order = $state<StudioWorkOrder>("known");

  const franchiseQuery = createApiQuery(() => ({
    key: keys.creators.franchise(source, id),
    fetch: () => getFranchisePage(source, id),
    enabled: !!source && !!id,
  }));
  const franchise = $derived(franchiseQuery.data);

  const worksQuery = createApiInfiniteQuery(() => ({
    key: keys.creators.franchiseWorks(source, id, order),
    fetch: (page: number) => getFranchiseWorks(source, id, { order, page }),
    getPageItems: (page: PagedResult<CreatorWorkDto>) => page.items,
    initialPageParam: 1,
    getNextPageParam: (
      last: PagedResult<CreatorWorkDto>,
      all: PagedResult<CreatorWorkDto>[],
    ) => (last.hasMore ? all.length + 1 : undefined),
    enabled: !!franchise && franchise.gameCount > 0,
    keepPreviousData: true,
  }));
  const works = $derived(worksQuery.data);
</script>

{#if franchiseQuery.error}
  <div class="mx-auto max-w-5xl px-5 py-6 md:px-8">
    <Banner variant="error">{franchiseQuery.error}</Banner>
    <a href="/app/games" onclick={goBack} class="btn btn-ghost mt-4">
      ← {m.common_back()}
    </a>
  </div>
{:else if franchise}
  <div class="mx-auto max-w-5xl px-5 pt-2 pb-10 md:px-8 md:pt-8">
    <PageHeader title={franchise.name} back="/app/games" backInHistory />

    <div
      class="grid grid-cols-[6rem_minmax(0,1fr)] items-end gap-x-4 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-x-6">
      <Poster
        src={franchise.coverUrl}
        title={franchise.name}
        alt=""
        caption={false}
        containerClass="rounded-xl" />
      <div class="flex min-w-0 flex-col gap-1.5">
        <p class="text-dim text-sm">{m.creator_franchise()}</p>
        <p class="timecode text-xs">
          {m.creator_count_games({ count: franchise.gameCount })}
        </p>
      </div>
    </div>

    {#if franchise.gameCount === 0}
      <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
    {:else}
      <div class="mt-8 flex flex-wrap items-center gap-2">
        <Combobox
          label={m.common_sort()}
          options={ORDER_OPTIONS}
          values={[order]}
          onChange={(v) => (order = (v[0] as StudioWorkOrder) ?? order)} />
      </div>
      {#if worksQuery.loading}
        <div class="mt-5"><PosterGridSkeleton size="small" count={12} /></div>
      {:else if worksQuery.error}
        <div class="mt-5">
          <Banner variant="error">{worksQuery.error}</Banner>
        </div>
      {:else}
        <div class="mt-5">
          <PosterGrid size="small">
            {#each works as work (work.sourceId)}
              <div
                class="min-w-0"
                animate:flip={{ duration: reduced ? 0 : 250 }}
                in:fade|global={{ duration: reduced ? 0 : 150 }}
                out:fade={{ duration: reduced ? 0 : 100 }}>
                <CreatorWorkCard {work} />
              </div>
            {/each}
          </PosterGrid>
        </div>
        {#if worksQuery.isFetchingNextPage}
          <div class="mt-5"><PosterGridSkeleton size="small" count={6} /></div>
        {:else if worksQuery.hasNextPage}
          <div
            aria-hidden="true"
            class="h-px"
            use:inView={{
              onEnter: () => worksQuery.fetchNextPage(),
              rootMargin: "400px",
            }}>
          </div>
        {/if}
      {/if}
    {/if}

    <p class="text-dim text-micro mt-8">{m.creator_franchise_notice()}</p>
    <p class="text-dim text-micro mt-1.5 flex items-center gap-1.5">
      <ProviderMark
        brand="igdb"
        decorative
        class="h-3 w-3 shrink-0 opacity-70" />
      {m.datasource_igdb_notice()}
    </p>
  </div>
{:else}
  <div
    class="mx-auto max-w-5xl px-5 pt-2 pb-10 md:px-8 md:pt-8"
    aria-hidden="true">
    <div class="flex min-h-14 items-center">
      <div class="skeleton h-7 w-2/3 max-w-xs rounded"></div>
    </div>
    <div
      class="mt-4 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-x-6">
      <div class="skeleton aspect-[2/3] rounded-xl"></div>
      <div class="flex flex-col gap-2 pt-1">
        <div class="skeleton h-3 w-1/2 max-w-40 rounded"></div>
      </div>
    </div>
    <div class="mt-10">
      <PosterGridSkeleton size="small" count={12} />
    </div>
  </div>
{/if}
