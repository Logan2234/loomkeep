<script lang="ts">
  import CountryMap from "#lib/stats/CountryMap.svelte";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import HistogramBars from "#lib/stats/HistogramBars.svelte";
  import InsufficientDataNotice from "#lib/stats/InsufficientDataNotice.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import LineChart from "#lib/stats/LineChart.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StackedBar from "#lib/stats/StackedBar.svelte";
  import StatFigure from "#lib/stats/StatFigure.svelte";
  import YearHeatmap from "#lib/stats/YearHeatmap.svelte";
  import TrendChart from "#lib/ui/TrendChart.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import type { Snippet } from "svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { foldAdminSearch } from "#lib/admin/admin-search.js";
  let { query = "" }: { query?: string } = $props();
  function matches(name: string) {
    return foldAdminSearch(name).includes(foldAdminSearch(query).trim());
  }
  let empty = $state(false);
  let selected = $state("");
  const rows = [
    { label: m.admin_components_sample_title_one().repeat(3), value: 42 },
    { label: m.admin_components_sample_title_two(), value: 8 },
    { label: m.admin_components_sample_title_three(), value: 0 },
  ];
  const points = [0, 2, 5, 0, 8, 3, 9].map((count, index) => ({
    periodStart: new Date(Date.UTC(2026, 9, index + 1)).toISOString(),
    count,
  }));
  const months = [3, 6, 0, 11, 8, 14, 5].map((value, index) => ({
    label: String(index + 1),
    value,
  }));
  const segments = [
    { label: DOMAINS.MEDIA.label, value: 24, color: "var(--stat-media)" },
    { label: DOMAINS.GAMES.label, value: 8, color: "var(--stat-games)" },
    { label: DOMAINS.BOOKS.label, value: 6, color: "var(--stat-books)" },
  ];
  const days = Array.from({ length: 120 }, (_, index) => ({
    date: new Date(Date.now() - index * 3 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    count: (index * 7) % 5,
  }));
</script>

{#snippet specimen(name: string, children: Snippet)}
  <article
    id={`specimen-${name.toLowerCase()}`}
    hidden={!matches(name)}
    class="border-border scroll-mt-6 border-t pt-8">
    <h3 class="font-display mb-4 text-lg font-bold">
      <a class="hover:text-accent" href={`#specimen-${name.toLowerCase()}`}>
        {name}
      </a>
    </h3>
    {@render children()}
  </article>
{/snippet}

{#snippet noData()}<EmptyState>{m.admin_no_data()}</EmptyState>{/snippet}

<div class="space-y-8">
  <button
    class="btn btn-ghost btn-sm"
    aria-pressed={empty}
    onclick={() => {
      empty = !empty;
      selected = "";
    }}>
    {empty ? m.admin_components_show_sample() : m.admin_components_show_empty()}
  </button>
  {@render specimen("Figure", figures)}
  {@render specimen("StatFigure", statFigures)}
  {@render specimen("KpiStrip", kpis)}
  {@render specimen("RankBars", ranks)}
  {@render specimen("HistogramBars", histogram)}
  {@render specimen("Columns", columns)}
  {@render specimen("LineChart", line)}
  {@render specimen("StackedBar", stacked)}
  {@render specimen("YearHeatmap", year)}
  {@render specimen("TrendChart", trend)}
  {@render specimen("CountryMap", countries)}
  {@render specimen("InsufficientDataNotice", insufficient)}
</div>

{#snippet figures()}
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
    <Figure large value={empty ? 0 : 1234} label={m.common_users()} />
    <Figure
      large
      value={empty ? 0 : 99.5}
      unit="%"
      label={m.admin_success_rate()} />
    <Figure
      value={empty ? 0 : 12}
      unit="h"
      label={m.admin_components_sample_title_two()}
      hint={m.admin_components_sample_meta()} />
  </div>
{/snippet}

{#snippet statFigures()}
  <div class="flex flex-wrap gap-6">
    <StatFigure value={empty ? 0 : 1234} label={m.common_users()} />
    <StatFigure
      value={empty ? 0 : 3}
      label={m.common_failure()}
      alert={!empty} />
  </div>
{/snippet}

{#snippet kpis()}
  <KpiStrip
    tiles={[
      { value: empty ? "0" : "1 234", label: m.common_users() },
      {
        value: empty ? m.admin_metric_no_sample() : "99.5",
        unit: empty ? undefined : "%",
        label: m.admin_success_rate(),
      },
      { value: empty ? "0" : "3", label: m.common_failure(), alert: !empty },
    ]} />
{/snippet}

{#snippet ranks()}
  {#if empty}{@render noData()}{:else}<RankBars items={rows} />{/if}
{/snippet}

{#snippet histogram()}
  {#if empty}{@render noData()}{:else}
    <HistogramBars
      bars={rows.map((row, index) => ({ ...row, label: String(index + 1) }))}
      onSelect={(label) => (selected = label)} />
  {/if}
  {#if selected}
    <p class="text-dim mt-2 text-sm" role="status">
      {m.common_selected()}: {selected}
    </p>
  {/if}
{/snippet}

{#snippet columns()}
  {#if empty}{@render noData()}{:else}
    <Columns points={months} label={m.common_stats()} onSelect={() => {}} />
  {/if}
{/snippet}

{#snippet line()}
  {#if empty}{@render noData()}{:else}<LineChart points={months} />{/if}
{/snippet}

{#snippet stacked()}
  {#if empty}{@render noData()}{:else}<StackedBar {segments} />{/if}
{/snippet}

{#snippet year()}<YearHeatmap days={empty ? [] : days} />{/snippet}

{#snippet trend()}
  {#if empty}{@render noData()}{:else}<TrendChart {points} period="day" />{/if}
{/snippet}

{#snippet countries()}
  {#if empty}{@render noData()}{:else}
    <CountryMap
      countries={[
        { country: "US", titles: 24, minutes: 3120 },
        { country: "FR", titles: 11, minutes: 1290 },
        { country: "JP", titles: 9, minutes: 2100 },
      ]} />
  {/if}
{/snippet}

{#snippet insufficient()}
  <InsufficientDataNotice renseignedRatio={empty ? 0 : 0.12} />
{/snippet}
