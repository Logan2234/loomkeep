<script lang="ts">
  // The home page's widgets: placed on the 12-column grid on a wide screen,
  // stacked in reading order (top row first, then left to right) on a
  // narrow one, each keeping its height — except the quick links, which grow
  // to show every link: a block made wide and short for a desktop would
  // otherwise hide most of them on a phone.
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { DESKTOP_QUERY } from "#lib/constants/media-queries.js";
  import { stackedJoints, stackOrder } from "#lib/home/grid.js";
  import {
    columnsToPixels,
    HOME_GAP,
    HOME_GRID_MIN_WIDTH,
    HOME_ROW_HEIGHT,
    hasGround,
    isFilled,
    isUntitled,
    rowsToPixels,
  } from "#lib/home/widgets.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { HOME_GRID_COLUMNS } from "@loomkeep/shared/contracts";
  import { MediaQuery } from "svelte/reactivity";
  import { fly } from "svelte/transition";
  import HomeWidget from "./HomeWidget.svelte";

  let { widgets }: { widgets: HomeWidgetBody[] } = $props();

  const desktop = new MediaQuery(DESKTOP_QUERY);

  let width = $state(0);
  const placed = $derived(width >= HOME_GRID_MIN_WIDTH);
  const ordered = $derived(stackOrder(widgets));
  // A vertical divider separates columns, which a stacked page no longer has.
  const stacked = $derived(ordered.filter((w) => w.type !== "dividerVertical"));
  const joints = $derived(stackedJoints(widgets, (w) => isFilled(w.type)));
  const rank = $derived(new Map(ordered.map((w, i) => [w.id, i])));

  /** A ground stops at the page's edges, which the grid itself runs past. */
  const BLEED = 17;
  const sizeOf = (widget: HomeWidgetBody) => ({
    width: columnsToPixels(widget.w, width),
    height: rowsToPixels(widget.h),
  });
  /** What a ground leaves on each side, at the edges of the page. */
  const insets = (widget: HomeWidgetBody) => {
    const inset = hasGround(widget.type, sizeOf(widget)) ? BLEED : 0;
    return {
      left: widget.x === 0 ? inset : 0,
      right: widget.x + widget.w === HOME_GRID_COLUMNS ? inset : 0,
    };
  };

  const reduced = prefersReducedMotion();
  // The page settles in reading order, a beat apart — short enough that the
  // last widget is in before anyone reaches for it.
  const settle = (id: string) => ({
    y: 10,
    duration: reduced ? 0 : 280,
    delay: reduced ? 0 : Math.min(rank.get(id) ?? 0, 8) * 45,
  });
</script>

<!-- 17px: a block's border and padding, so that without its frame the content
     lines up with the page title. -->
<div bind:clientWidth={width} class="-mx-[17px]">
  {#if width > 0 && placed}
    <div
      class="grid"
      style:grid-template-columns={`repeat(${HOME_GRID_COLUMNS}, minmax(0, 1fr))`}
      style:grid-auto-rows={`${HOME_ROW_HEIGHT}px`}
      style:gap={`${HOME_GAP}px`}>
      {#each widgets as widget (widget.id)}
        {@const joint = joints.get(widget.id)}
        {@const inset = insets(widget)}
        {@const { width: cell, height } = sizeOf(widget)}
        <div
          class="min-w-0 {isUntitled(widget.type) ? 'px-[17px]' : ''} {joint
            ? 'home-ground'
            : ''}"
          class:joined-above={joint?.above}
          class:joined-below={joint?.below}
          style:margin-left={`${inset.left}px`}
          style:margin-right={`${inset.right}px`}
          style:grid-column={`${widget.x + 1} / span ${widget.w}`}
          style:grid-row={`${widget.y + 1} / span ${widget.h}`}
          data-welcome-land
          in:fly|global={settle(widget.id)}>
          <HomeWidget
            {widget}
            size={{ width: cell - inset.left - inset.right, height }} />
        </div>
      {/each}
    </div>
  {:else if width > 0}
    <div class="flex flex-col" style:gap={`${HOME_GAP}px`}>
      {#each stacked as widget (widget.id)}
        {@const height = rowsToPixels(widget.h)}
        {@const grounded = hasGround(widget.type, { width, height })}
        <div
          class="{grounded ? 'mx-[17px]' : ''} {isFilled(widget.type)
            ? 'home-ground'
            : isUntitled(widget.type)
              ? 'px-[17px]'
              : ''}"
          style:height={widget.type === "quickLinks"
            ? undefined
            : `${height}px`}
          style:min-height={`${height}px`}
          data-welcome-land
          in:fly|global={settle(widget.id)}>
          <HomeWidget
            {widget}
            stacked={!desktop.current}
            size={{ width: grounded ? width - 2 * BLEED : width, height }} />
        </div>
      {/each}
    </div>
  {/if}
</div>
