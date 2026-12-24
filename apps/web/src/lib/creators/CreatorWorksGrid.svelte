<script lang="ts">
  // The works of a franchise or a studio, 20 at a time as the page scrolls,
  // under their sort order.
  import LoadMoreSentinel from "#lib/ui/LoadMoreSentinel.svelte";
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import CreatorTiles from "./CreatorTiles.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import CreatorWorkCard from "#lib/creators/CreatorWorkCard.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { StudioWorkOrder } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  let {
    query,
    order = $bindable(),
    shownKey,
  }: {
    query: {
      readonly data: CreatorWorkDto[];
      readonly loading: boolean;
      readonly error: string | null;
      readonly hasNextPage: boolean;
      readonly isFetchingNextPage: boolean;
      fetchNextPage: () => void;
    };
    order: StudioWorkOrder;
    /** The works' own query key, refetched once one is added (V2). */
    shownKey: readonly unknown[];
  } = $props();

  const v2 = isUiV2();

  const ORDER_OPTIONS = [
    { label: m.creator_order_known(), value: "known" },
    { label: m.creator_order_newest(), value: "newest" },
    { label: m.creator_order_oldest(), value: "oldest" },
  ];
  const reduced = prefersReducedMotion();
</script>

<div
  class="v2:justify-end v2:text-sm v2:text-dim flex flex-wrap items-center gap-2">
  <Combobox
    inline={v2}
    label={m.common_sort()}
    options={ORDER_OPTIONS}
    values={[order]}
    onChange={(v) => (order = (v[0] as StudioWorkOrder) ?? order)} />
</div>
{#if v2 && !query.error && (query.loading || query.data.length > 0)}
  <div class="mt-5">
    <CreatorTiles
      works={query.data}
      {shownKey}
      loading={query.loading ? 12 : query.isFetchingNextPage ? 6 : 0} />
  </div>
  {#if !query.loading && !query.isFetchingNextPage}
    <LoadMoreSentinel {query} class="h-px" />
  {/if}
{:else if query.loading}
  <div class="mt-5"><PosterGridSkeleton size="small" count={12} /></div>
{:else if query.error}
  <div class="mt-5"><Banner variant="error">{query.error}</Banner></div>
{:else if query.data.length === 0}
  <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
{:else}
  <div class="mt-5">
    <PosterGrid size="small">
      {#each query.data as work (`${work.type}:${work.sourceId}`)}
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
  {#if query.isFetchingNextPage}
    <div class="mt-5"><PosterGridSkeleton size="small" count={6} /></div>
  {:else}
    <LoadMoreSentinel {query} class="h-px" />
  {/if}
{/if}
