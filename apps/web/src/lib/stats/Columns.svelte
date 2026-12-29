<script lang="ts">
  import type { ChartDatum } from "#lib/types/chart.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";

  // One bar per value. The bar under the pointer, or the last one tapped, says
  // its own.
  let {
    points,
    label,
    height = 130,
    labelEvery = 1,
    format = formatNumber,
    onSelect,
  }: {
    points: ChartDatum[];
    /** What the bars count, for a screen reader. */
    label: string;
    height?: number;
    /** Names one bar out of this many, when they'd run into each other. */
    labelEvery?: number;
    format?: (value: number) => string;
    onSelect?: (label: string) => void;
  } = $props();

  /** A phone has no room for twelve months' names. */
  const nameEvery = $derived(
    layout.compact && points.length > 10 ? Math.max(labelEvery, 2) : labelEvery,
  );
  const max = $derived(Math.max(1, ...points.map((point) => point.value)));

  let shown = $state<number | null>(null);

  // Starts flat and grows once painted; the double frame lets that first
  // paint happen.
  let mounted = $state(false);
  $effect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => (mounted = true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  });

  const barHeight = (value: number) =>
    mounted && value > 0 ? Math.max(4, Math.round((value / max) * height)) : 2;
</script>

{#snippet column(point: ChartDatum, i: number)}
  <span
    class="text-fg block h-5 text-sm font-semibold whitespace-nowrap tabular-nums transition-[opacity,translate] duration-150 {shown ===
    i
      ? ''
      : 'translate-y-1 opacity-0'}">
    {format(point.value)}
  </span>
  <span
    class="mx-auto block w-full max-w-6.5 rounded-t transition-[height,filter,opacity,scale] duration-300 ease-out motion-reduce:transition-none {point.value ===
    0
      ? 'bg-surface-2'
      : 'bg-accent'} {shown === null
      ? ''
      : shown === i
        ? 'scale-x-108'
        : 'opacity-40 brightness-100 '}"
    style:height={`${barHeight(point.value)}px`}></span>
  <span class="text-dim mt-1.5 block h-4 text-xs whitespace-nowrap">
    {i % nameEvery === 0 ? point.label : ""}
  </span>
{/snippet}

<div
  class="flex min-w-0 items-end gap-0.75"
  role={onSelect ? "group" : "img"}
  aria-label={onSelect
    ? label
    : `${label}. ${points.map((point) => `${point.label}: ${format(point.value)}`).join(", ")}`}
  onpointerleave={() => (shown = null)}>
  {#each points as point, i (i)}
    {#if onSelect}
      <button
        type="button"
        class="flex min-w-0 flex-1 flex-col items-center justify-end"
        aria-label="{point.label}: {format(point.value)}"
        onpointerenter={() => (shown = i)}
        onfocus={() => (shown = i)}
        onblur={() => (shown = null)}
        onclick={() => onSelect(point.label)}>
        {@render column(point, i)}
      </button>
    {:else}
      <span
        class="flex min-w-0 flex-1 flex-col items-center justify-end"
        onpointerenter={() => (shown = i)}>
        {@render column(point, i)}
      </span>
    {/if}
  {/each}
</div>
