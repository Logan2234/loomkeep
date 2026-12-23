<script lang="ts">
  // A game franchise's page: its name, then every game of it that has a page
  // of its own, 20 at a time, with the viewer's status. One grid, no grouping:
  // IGDB's sub-series ("collections") are too uneven to group by.
  import { getFranchisePage, getFranchiseWorks } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CreatorPageSkeleton from "#lib/creators/CreatorPageSkeleton.svelte";
  import CreatorWorksGrid from "#lib/creators/CreatorWorksGrid.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Poster from "#lib/work/Poster.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type {
    CreatorSource,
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

  const worksKey = $derived(keys.creators.franchiseWorks(source, id, order));
  const worksQuery = createPagedQuery(() => ({
    key: worksKey,
    fetch: (page) => getFranchiseWorks(source, id, { order, page }),
    enabled: !!franchise && franchise.gameCount > 0,
    keepPreviousData: true,
  }));
</script>

<svelte:head>
  <title
    >{franchise
      ? `${franchise.name} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if franchiseQuery.error}
  <div class="mx-auto max-w-5xl px-5 py-6 md:px-8">
    <Banner variant="error">{franchiseQuery.error}</Banner>
    <a href="/app/games" onclick={goBack} class="btn btn-ghost mt-4">
      ← {m.common_back()}
    </a>
  </div>
{:else if franchise && isUiV2()}
  <WorkStage
    title={franchise.name}
    backdropUrl={null}
    coverUrl={franchise.coverUrl}
    backHref="/app/games"
    backLabel={m.common_back()}
    summary={m.creator_franchise()}>
    {#snippet pills()}
      <span class="stage-pill">{m.creator_franchise()}</span>
    {/snippet}
    <p class="text-soft mt-2.5">
      {m.creator_count_games({ count: franchise.gameCount })}
    </p>
  </WorkStage>
  <div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
    {#if franchise.gameCount === 0}
      <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
    {:else}
      <div class="mt-8">
        <CreatorWorksGrid query={worksQuery} bind:order shownKey={worksKey} />
      </div>
    {/if}
    <footer class="text-dim mt-12 flex flex-col gap-1.5 text-xs">
      <p>{m.creator_franchise_notice()}</p>
      <p class="flex items-center gap-1.5">
        <ProviderMark brand="igdb" decorative class="h-3 w-3 shrink-0" />
        {m.datasource_igdb_notice()}
      </p>
    </footer>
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
        <CreatorWorksGrid query={worksQuery} bind:order shownKey={worksKey} />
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
  <CreatorPageSkeleton cover="poster" backHref="/app/games" />
{/if}
