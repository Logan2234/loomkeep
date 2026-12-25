<script lang="ts">
  import { type ChartDatum } from "#lib/types/chart.js";

  import { formatNumber, PERCENT_OPTIONS } from "#lib/ui/format.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedStatusControl from "#lib/library/SegmentedStatusControl.svelte";

  type Segment = ChartDatum & {
    color: string;
    altValue?: number;
    /** V2: before the name. */
    icon?: IconName;
  };

  let {
    segments,
    toggle,
    formatValue = formatNumber,
  }: {
    segments: Segment[];
    toggle?: { primaryLabel: string; altLabel: string };
    formatValue?: (value: number) => string;
  } = $props();

  const v2 = isUiV2();
  const canToggle = $derived(
    !!toggle && segments.every((s) => s.altValue !== undefined),
  );
  let usingAlt = $state(false);

  const active = $derived(
    segments.map((s) => ({
      ...s,
      shown: usingAlt && canToggle ? (s.altValue ?? s.value) : s.value,
    })),
  );
  const total = $derived(
    Math.max(
      1,
      active.reduce((sum, s) => sum + s.shown, 0),
    ),
  );

  type ToggleChoice = "primary" | "alt";
  const toggleMeta = $derived(
    toggle
      ? ({
          primary: { label: toggle.primaryLabel },
          alt: { label: toggle.altLabel },
        } as Record<ToggleChoice, { label: string }>)
      : undefined,
  );

  // Starts empty and grows to real widths a frame after mount, rather than
  // appearing already filled — each segment's own `transition:` then
  // animates later changes (the Temps/Nombre toggle) too.
  let mounted = $state(false);
  $effect(() => {
    // Double rAF: a single one can race the element's very first paint, so
    // the "0%" starting width never actually gets painted before it jumps to
    // the target — the second frame guarantees that first paint happens.
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => (mounted = true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  });
</script>

{#if canToggle && toggleMeta}
  <div class="mb-3 flex justify-end">
    <div class="w-40">
      <SegmentedStatusControl
        statuses={["primary", "alt"] as ToggleChoice[]}
        current={usingAlt ? "alt" : "primary"}
        disabled={false}
        meta={toggleMeta}
        desc={{ primary: toggle!.primaryLabel, alt: toggle!.altLabel }}
        activeClass={{
          primary: "bg-surface text-fg shadow-sm",
          alt: "bg-surface text-fg shadow-sm",
        }}
        onSelect={(c) => (usingAlt = c === "alt")} />
    </div>
  </div>
{/if}

<div
  class="flex overflow-hidden {v2
    ? 'h-5 gap-0.5'
    : 'bg-surface-2 h-3.5 rounded-full'}">
  {#each active as s (s.label)}
    {#if s.shown > 0}
      <div
        class="segment v2:rounded"
        style="width:{mounted
          ? (s.shown / total) * 100
          : 0}%;background:{s.color}">
      </div>
    {/if}
  {/each}
</div>

<ul class="v2:gap-0 mt-3.5 flex flex-col gap-2">
  {#each active as s (s.label)}
    <li class="v2:min-h-9 v2:text-base flex items-center gap-2.5 text-sm">
      <span class="h-3 w-3 shrink-0 rounded-sm" style="background:{s.color}"
      ></span>
      {#if s.icon}
        <Icon name={s.icon} class="text-soft h-4.5 w-4.5 shrink-0" />
      {/if}
      <span class="flex-1 truncate">{s.label}</span>
      {#if v2}
        <span class="font-bold tabular-nums">{formatValue(s.shown)}</span>
        <span class="text-dim w-13 text-right tabular-nums">
          {formatNumber(s.shown / total, PERCENT_OPTIONS)}
        </span>
      {:else}
        <span class="timecode">
          {formatValue(s.shown)} · {formatNumber(
            s.shown / total,
            PERCENT_OPTIONS,
          )}
        </span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  /* prefers-reduced-motion is handled globally in app.css. */
  .segment {
    transition: width 300ms ease-out;
  }
</style>
