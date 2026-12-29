<script lang="ts">
  // The works of a franchise or a studio, 20 at a time as the page scrolls,
  // under their sort order.
  import LoadMoreSentinel from "#lib/ui/LoadMoreSentinel.svelte";
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import CreatorTiles from "./CreatorTiles.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { StudioWorkOrder } from "@loomkeep/shared/contracts";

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
    /** The works' own query key, refetched once one is added. */
    shownKey: readonly unknown[];
  } = $props();

  const ORDER_OPTIONS = [
    { label: m.creator_order_known(), value: "known" },
    { label: m.creator_order_newest(), value: "newest" },
    { label: m.creator_order_oldest(), value: "oldest" },
  ];
</script>

<div class="text-dim flex flex-wrap items-center justify-end gap-2 text-sm">
  <Combobox
    inline={true}
    label={m.common_sort()}
    options={ORDER_OPTIONS}
    values={[order]}
    onChange={(v) => (order = (v[0] as StudioWorkOrder) ?? order)} />
</div>
{#if !query.error && (query.loading || query.data.length > 0)}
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
{:else}
  <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
{/if}
