<script lang="ts">
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import CountFlash from "#lib/ui/CountFlash.svelte";
  import EmptyArt, { type EmptyArtName } from "#lib/ui/EmptyArt.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import RollingNumber from "#lib/ui/RollingNumber.svelte";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let { part }: { part: "empty" | "skeletons" | "more" | "numbers" } = $props();

  const ARTS = Object.keys({
    projector: true,
    tv: true,
    controller: true,
    book: true,
    vinyl: true,
    search: true,
    list: true,
    star: true,
    people: true,
    bell: true,
    calendar: true,
    chart: true,
    trophy: true,
    chat: true,
    shield: true,
    key: true,
    import: true,
  } satisfies Record<EmptyArtName, true>) as EmptyArtName[];

  let expanded = $state(false);
  let count = $state(128);
</script>

{#if part === "empty"}
  <div class="grid gap-4 md:grid-cols-2">
    <EmptyState
      art="book"
      title={m.admin_components_empty_title()}
      padding="py-12">
      {m.admin_components_empty_body()}
    </EmptyState>
    <EmptyState art="people" title={m.admin_components_empty_title()} compact />
  </div>
  <div class="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-7">
    {#each ARTS as art (art)}
      <div class="flex flex-col items-center gap-1.5">
        <EmptyArt name={art} class="h-14 w-auto" />
        <code class="text-dim text-xs">{art}</code>
      </div>
    {/each}
  </div>
{:else if part === "skeletons"}
  <KpiStripSkeleton count={3} />
  <div class="mt-4"><RankBarsSkeleton count={3} /></div>
{:else if part === "more"}
  <div class="flex max-w-xl flex-col gap-5">
    <ClampedText text={m.admin_components_tooltip_long_text().repeat(4)} />
    <SeeMore {expanded} onclick={() => (expanded = !expanded)} />
    <SeeMore {expanded} onclick={() => (expanded = !expanded)} ruled />
    <div class="flex flex-wrap gap-3">
      <LoadMoreButton
        query={{ isFetchingNextPage: false, fetchNextPage: () => {} }} />
      <LoadMoreButton
        query={{ isFetchingNextPage: true, fetchNextPage: () => {} }} />
    </div>
    <QueryErrorBanner
      message={m.admin_components_banner_error()}
      onRetry={() => {}} />
  </div>
{:else}
  <div class="flex flex-wrap items-center gap-6">
    <button type="button" class="btn btn-ghost" onclick={() => (count += 7)}>
      +7
    </button>
    <button type="button" class="btn btn-ghost" onclick={() => (count -= 7)}>
      -7
    </button>
    <RollingNumber
      value={count}
      class="font-display text-3xl font-extrabold tabular-nums" />
    <CountFlash
      value={count}
      class="font-display text-3xl font-extrabold tabular-nums" />
    <RollingNumber value={null} class="font-display text-3xl font-extrabold" />
  </div>
{/if}
