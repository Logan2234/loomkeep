<script lang="ts">
  import { layout } from "#lib/shell/layout.svelte.js";
  import StageBack from "./StageBack.svelte";

  // A V2 page built on `WorkStage`, loading: the same shapes in the same
  // places, so that nothing jumps and a tapped cover flies to where it lands.
  let {
    backHref,
    backLabel,
    imageUrl = null,
    square = false,
    cover = true,
    portrait = false,
    actions = true,
    short = false,
  }: {
    backHref: string;
    backLabel: string;
    /** The cover already known, carried over from the page before. */
    imageUrl?: string | null;
    square?: boolean;
    /** False when a phone opens on a backdrop, without the cover. */
    cover?: boolean;
    /** A person or a studio rather than a work. */
    portrait?: boolean;
    actions?: boolean;
    /** A list: no picture to make room for. */
    short?: boolean;
  } = $props();
</script>

<div>
  <div
    class="mx-auto flex max-w-6xl flex-col px-5 pt-4 md:px-8 md:pt-6 {cover
      ? ''
      : 'min-h-[30rem]'} {short ? '' : 'md:min-h-[min(33rem,72svh)]'}">
    <StageBack href={backHref} label={backLabel} />
    <div
      aria-hidden="true"
      class="mt-6 flex flex-1 flex-col justify-end gap-6 md:flex-row md:items-end md:justify-start md:gap-9">
      {#if cover || !layout.compact}
        <div
          data-detail-poster={portrait ? undefined : ""}
          data-detail-portrait={portrait ? "" : undefined}
          class="skeleton mx-auto shrink-0 overflow-hidden rounded-xl md:mx-0 {square
            ? 'aspect-square w-56 md:w-57.5'
            : 'aspect-2/3 w-40 md:w-47.5'}">
          {#if imageUrl}
            <img src={imageUrl} alt="" class="h-full w-full object-cover" />
          {/if}
        </div>
      {/if}
      <div class="min-w-0 md:flex-1">
        <div class="flex gap-2">
          <div class="skeleton h-8 w-24 rounded-full"></div>
          <div class="skeleton h-8 w-16 rounded-full"></div>
        </div>
        <div
          class="skeleton mt-3 h-10 w-3/4 max-w-lg rounded-xl md:h-17 md:w-2/3">
        </div>
        <div class="skeleton mt-4 h-4 w-1/2 max-w-xs rounded"></div>
        {#if actions}
          <div class="mt-6 flex gap-2.5">
            <div
              class="skeleton h-11 flex-1 rounded-[10px] md:w-36 md:flex-none">
            </div>
            <div class="skeleton hidden h-11 w-44 rounded-[10px] md:block">
            </div>
          </div>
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
