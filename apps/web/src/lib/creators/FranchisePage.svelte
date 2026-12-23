<script lang="ts">
  // A game franchise's page: its name, then every game of it that has a page
  // of its own, 20 at a time, with the viewer's status. One grid, no grouping:
  // IGDB's sub-series ("collections") are too uneven to group by.
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import { getFranchisePage, getFranchiseWorks } from "#lib/api/client.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CreatorPageSkeleton from "#lib/creators/CreatorPageSkeleton.svelte";
  import CreatorWorksGrid from "#lib/creators/CreatorWorksGrid.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type {
    CreatorSource,
    PagedResult,
    StudioWorkOrder,
  } from "@loomkeep/shared/contracts";

  let { source, id }: { source: CreatorSource; id: string } = $props();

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
      <div class="mt-8">
        <CreatorWorksGrid query={worksQuery} bind:order />
      </div>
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
  <CreatorPageSkeleton cover="poster" />
{/if}
