<script lang="ts">
  import type { VideoCountryDto } from "#lib/api/generated/contracts.js";
  import { formatHours, formatRegion } from "#lib/ui/format.js";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";
  import { countryShade } from "./country-map.js";

  // Where the films and series someone watched come from: a choropleth next
  // to the full ranking, which also carries the countries too small to draw
  // (Singapore, Malta) and is what a screen reader reads. The hovered country
  // is outlined rather than the others dimmed: dimming washed the whole map
  // out whenever the hovered country was a pale one.
  type Metric = "titles" | "minutes";

  let {
    countries,
    metric = $bindable("titles"),
  }: {
    countries: VideoCountryDto[];
    /** Switched from the block's title. */
    metric?: Metric;
  } = $props();

  const LISTED = 8;
  let allListed = $state(false);

  // ~80 kB of paths, fetched only once the stats page shows the section.
  let map = $state<{
    width: number;
    height: number;
    countries: Record<string, string>;
  } | null>(null);
  onMount(() => {
    void import("./world-map.json").then((module) => (map = module.default));
  });

  const byCode = $derived(new Map(countries.map((c) => [c.country, c])));
  const max = $derived(Math.max(1, ...countries.map((c) => c[metric])));

  const titlesLabel = (count: number) =>
    count === 1
      ? m.stats_video_country_titles_one({ count })
      : m.stats_video_country_titles_many({ count });
  const valueLabel = (c: VideoCountryDto, by: Metric) =>
    by === "titles" ? titlesLabel(c.titles) : formatHours(c.minutes);

  const items = $derived(
    [...countries]
      .sort((a, b) => b[metric] - a[metric])
      .map((c) => ({
        label: formatRegion(c.country),
        value: c[metric],
        display: valueLabel(c, metric),
      })),
  );

  let hovered = $state<string | null>(null);
  const hoveredCountry = $derived(hovered ? byCode.get(hovered) : undefined);
</script>

<div
  class="grid items-center gap-10 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
  <div class="flex min-w-0 flex-col justify-center gap-2">
    {#if map}
      <svg
        viewBox="0 0 {map.width} {map.height}"
        class="h-auto w-full"
        aria-hidden="true"
        onpointerover={(event) => {
          const code = (event.target as Element).getAttribute("data-code");
          hovered = code && byCode.has(code) ? code : null;
        }}
        onpointerleave={(event) => {
          // A finger leaves as it lifts: the tapped country stays.
          if (event.pointerType !== "touch") hovered = null;
        }}>
        {#each Object.entries(map.countries) as [code, d] (code)}
          {@const country = byCode.get(code)}
          <path
            {d}
            data-code={code}
            fill={country
              ? countryShade(country[metric], max)
              : "var(--surface-2)"}
            stroke="var(--bg)"
            stroke-width="0.6"
            stroke-linejoin="round" />
        {/each}
        {#if hovered}
          <path
            d={map.countries[hovered]}
            fill="none"
            stroke="var(--fg)"
            stroke-width="1.6"
            stroke-linejoin="round"
            pointer-events="none" />
        {/if}
      </svg>
    {:else}
      <div class="bg-surface-2 aspect-[2/1] w-full animate-pulse rounded-lg">
      </div>
    {/if}
    <p class="text-dim min-h-5 text-sm" aria-hidden="true">
      {#if hoveredCountry}
        <span class="text-fg font-semibold">
          {formatRegion(hoveredCountry.country)}
        </span>
        · {titlesLabel(hoveredCountry.titles)} · {formatHours(
          hoveredCountry.minutes,
        )}
      {:else}
        {m.stats_video_countries_hint()}
      {/if}
    </p>
  </div>
  <div class="min-w-0">
    <ul>
      {#each allListed ? items : items.slice(0, LISTED) as item (item.label)}
        <li class="flex min-h-9 items-center gap-3">
          <span class="min-w-0 flex-1 truncate">{item.label}</span>
          <span class="text-soft tabular-nums">{item.display}</span>
        </li>
      {/each}
    </ul>
    {#if items.length > LISTED}
      <SeeMore
        expanded={allListed}
        more={m.common_view_all_count({ count: items.length })}
        onclick={() => (allListed = true)}
        class="mt-2" />
    {/if}
  </div>
</div>
