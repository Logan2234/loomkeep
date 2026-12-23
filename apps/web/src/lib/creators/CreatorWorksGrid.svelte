<script lang="ts">
  // The works of a franchise or a studio, 20 at a time as the page scrolls,
  // under their sort order.
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import { inView } from "#lib/actions/inView.js";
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
  } = $props();

  const ORDER_OPTIONS = [
    { label: m.creator_order_known(), value: "known" },
    { label: m.creator_order_newest(), value: "newest" },
    { label: m.creator_order_oldest(), value: "oldest" },
  ];
  const reduced = prefersReducedMotion();
</script>

<div class="flex flex-wrap items-center gap-2">
  <Combobox
    label={m.common_sort()}
    options={ORDER_OPTIONS}
    values={[order]}
    onChange={(v) => (order = (v[0] as StudioWorkOrder) ?? order)} />
</div>
{#if query.loading}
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
  {:else if query.hasNextPage}
    <div
      aria-hidden="true"
      class="h-px"
      use:inView={{
        onEnter: () => query.fetchNextPage(),
        rootMargin: "400px",
      }}>
    </div>
  {/if}
{/if}
