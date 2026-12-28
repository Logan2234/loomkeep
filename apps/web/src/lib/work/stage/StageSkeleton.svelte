<script lang="ts">
  import { layout } from "#lib/shell/layout.svelte.js";
  import StageBack from "./StageBack.svelte";

  // A page built on `WorkStage`, loading: the same shapes in the same
  // places, so that nothing jumps and a tapped cover flies to where it lands.
  let {
    backHref,
    backLabel,
    imageUrl = null,
    square = false,
    cover = true,
    portrait = false,
    actions = true,
  }: {
    backHref: string;
    backLabel: string;
    /** The cover already known, carried over from the page before. */
    imageUrl?: string | null;
    square?: boolean;
    /** False when the page opens on a backdrop: taller, and with its cover
     * small beside the title on a phone. */
    cover?: boolean;
    /** A person or a studio rather than a work. */
    portrait?: boolean;
    actions?: boolean;
  } = $props();
</script>

{#snippet poster(shape: string)}
  <div
    data-pending
    data-detail-poster={portrait ? undefined : ""}
    data-detail-portrait={portrait ? "" : undefined}
    class="skeleton shrink-0 overflow-hidden rounded-xl {shape}">
    {#if imageUrl}
      <img src={imageUrl} alt="" class="h-full w-full object-cover" />
    {/if}
  </div>
{/snippet}

<div>
  <div
    class="mx-auto flex max-w-6xl flex-col px-5 pt-4 md:px-8 md:pt-6 {cover
      ? ''
      : 'min-h-[30rem] md:min-h-[min(33rem,72svh)]'}">
    <StageBack href={backHref} label={backLabel} />
    <div
      aria-hidden="true"
      class="mt-6 flex flex-1 flex-col justify-end gap-6 md:flex-row md:items-end md:justify-start md:gap-9 {cover
        ? 'md:mt-9'
        : ''}">
      {#if cover || !layout.compact}
        {@render poster(
          square
            ? "mx-auto aspect-square w-56 md:mx-0 md:w-57.5"
            : "mx-auto aspect-2/3 w-40 md:mx-0 md:w-47.5",
        )}
      {/if}
      <div class="min-w-0 md:flex-1">
        <div class="flex items-end gap-4">
          <div class="min-w-0 flex-1">
            <div class="flex gap-2">
              <div class="skeleton h-8 w-24 rounded-full"></div>
              <div class="skeleton h-8 w-16 rounded-full"></div>
            </div>
            <div
              class="skeleton mt-3 h-10 w-3/4 max-w-lg rounded-xl md:h-17 md:w-2/3">
            </div>
          </div>
          {#if !cover && layout.compact}
            {@render poster("aspect-2/3 w-22")}
          {/if}
        </div>
        <div class="skeleton mt-4 h-4 w-1/2 max-w-xs rounded"></div>
        {#if !cover}
          <div class="skeleton mt-4 h-9 w-24 rounded-[10px] md:hidden"></div>
        {/if}
        {#if actions}
          <div class="mt-6 flex gap-2.5">
            <div
              class="skeleton h-11 flex-1 rounded-[10px] md:w-36 md:flex-none">
            </div>
            <div class="skeleton hidden h-11 w-44 rounded-[10px] md:block">
            </div>
          </div>
          {#if !cover}
            <div class="mt-3 flex h-10 items-center gap-6 pl-3 md:hidden">
              {#each { length: 5 }, i (i)}
                <div class="skeleton h-5 w-5 rounded"></div>
              {/each}
            </div>
          {/if}
        {/if}
      </div>
    </div>
  </div>
  <div aria-hidden="true" class="mx-auto max-w-6xl px-5 pt-9 pb-10 md:px-8">
    <div class="skeleton h-7 w-48 rounded-lg"></div>
    <div class="skeleton mt-4 h-2.5 w-full rounded-full"></div>
    <div class="mt-10 flex max-w-2xl flex-col gap-3">
      <div class="skeleton h-4 w-full rounded"></div>
      <div class="skeleton h-4 w-11/12 rounded"></div>
      <div class="skeleton h-4 w-2/3 rounded"></div>
    </div>
  </div>
</div>
