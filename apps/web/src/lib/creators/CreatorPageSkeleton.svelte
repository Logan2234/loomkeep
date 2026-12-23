<script lang="ts">
  // The page of a franchise (a poster) or a studio (a square logo) loading.
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import StageSkeleton from "#lib/work/stage/StageSkeleton.svelte";
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";

  let { cover, backHref }: { cover: "poster" | "logo"; backHref: string } =
    $props();
</script>

{#if isUiV2()}
  <StageSkeleton
    {backHref}
    backLabel={m.common_back()}
    portrait
    actions={false}
    square={cover === "logo"} />
{:else}
  <div
    class="mx-auto max-w-5xl px-5 pt-2 pb-10 md:px-8 md:pt-8"
    aria-hidden="true">
    <div class="flex min-h-14 items-center">
      <div class="skeleton h-7 w-2/3 max-w-xs rounded"></div>
    </div>
    <div
      class="mt-4 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-x-6">
      <div
        class="skeleton rounded-xl {cover === 'poster'
          ? 'aspect-[2/3]'
          : 'aspect-square'}">
      </div>
      <div class="flex flex-col gap-2 pt-1">
        <div class="skeleton h-3 w-1/2 max-w-40 rounded"></div>
        {#if cover === "logo"}
          <div class="skeleton h-3 w-1/3 max-w-32 rounded"></div>
        {/if}
      </div>
    </div>
    <div class="mt-10">
      <PosterGridSkeleton size="small" count={12} />
    </div>
  </div>
{/if}
