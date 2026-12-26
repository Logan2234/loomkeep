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
  import PageError from "#lib/ui/PageError.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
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
  <PageError
    message={franchiseQuery.error}
    icon="gamepad"
    backHref="/app/games" />
{:else if franchise}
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
{:else}
  <CreatorPageSkeleton cover="poster" backHref="/app/games" />
{/if}
