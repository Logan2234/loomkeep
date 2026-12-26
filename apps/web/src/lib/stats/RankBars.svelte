<script lang="ts">
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { type ChartDatum } from "#lib/types/chart.js";

  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber } from "#lib/ui/format.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cubicOut } from "svelte/easing";
  import { slide } from "svelte/transition";

  let {
    items,
    initialCount = 5,
  }: {
    items: (ChartDatum & {
      /** Any CSS colour (e.g. a domain token); overrides the accent fill. */
      color?: string;
      /** Printed instead of `value` when the raw number isn't readable ("64 Mo"). */
      display?: string;
      /** Small qualifier pinned after the label (a quota share, "sans limite"…). */
      badge?: { text: string; tone?: "neutral" | "warn" };
    })[];
    initialCount?: number;
  } = $props();

  let expanded = $state(false);

  const reduced = prefersReducedMotion();

  const first = $derived(items.slice(0, initialCount));
  const rest = $derived(items.slice(initialCount));
  const max = $derived(Math.max(1, ...items.map((i) => i.value)));
</script>

{#snippet row(item: (typeof items)[number])}
  <li class="rank-bar">
    <div
      class="v2:mb-1.5 v2:text-base mb-1 flex items-center justify-between gap-2 text-sm">
      <span class="flex min-w-0 items-center gap-1.5">
        <span class="truncate">{item.label}</span>
        {#if item.badge}
          <span
            class="shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.625rem] {item
              .badge.tone === 'warn'
              ? 'bg-accent/15 text-accent'
              : 'bg-surface-2 text-dim'}">
            {item.badge.text}
          </span>
        {/if}
      </span>
      <span class="rank-value timecode v2:text-soft v2:text-base shrink-0">
        {item.display ?? formatNumber(item.value)}
      </span>
    </div>
    <ProgressBar
      value={(item.value / max) * 100}
      label={m.common_selection_summary({
        label: item.label,
        selection: item.display ?? formatNumber(item.value),
      })}
      height="h-2"
      fillClass=""
      fillStyle="background:{item.color ?? 'var(--accent)'}" />
  </li>
{/snippet}

{#if items.length === 0}
  <p class="text-dim text-sm">{m.common_nothing_yet()}</p>
{:else}
  <ul class="rank-bars flex flex-col gap-3">
    {#each first as item (item.label)}
      {@render row(item)}
    {/each}
  </ul>
  {#if expanded && rest.length > 0}
    <div transition:slide={{ duration: reduced ? 0 : 260, easing: cubicOut }}>
      <ul class="rank-bars flex flex-col gap-3 pt-3">
        {#each rest as item (item.label)}
          {@render row(item)}
        {/each}
      </ul>
    </div>
  {/if}
  {#if rest.length > 0}
    <SeeMore
      {expanded}
      onclick={() => (expanded = !expanded)}
      more={m.common_view_all_count({ count: items.length })}
      ruled
      class="mt-3.5" />
  {/if}
{/if}
