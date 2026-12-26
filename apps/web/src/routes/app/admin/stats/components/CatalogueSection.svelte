<script lang="ts">
  // "Catalogue & cache": what the on-demand cache holds, how fresh it is and
  // how much of it is actually shared between accounts.
  import StatsCard from "./StatsCard.svelte";
  import type { AdminCatalogueSectionDto } from "#lib/api/generated/contracts.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import {
    STATS_DOMAIN_COLOR_VAR,
    STATS_DOMAIN_LABEL,
  } from "#lib/stats/stats-domain.js";
  import { formatNumber, formatPercent } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import Sparkline from "./Sparkline.svelte";
  import StatFigure from "#lib/stats/StatFigure.svelte";

  let { stats }: { stats: AdminCatalogueSectionDto } = $props();

  // Titles can collide across domains ("Dune" the film and the book), so the
  // domain disambiguates the duplicates rather than every row.
  const popularItems = $derived.by(() => {
    const seen = new Map<string, number>();
    for (const w of stats.popular)
      seen.set(w.title, (seen.get(w.title) ?? 0) + 1);
    return stats.popular.map((w) => ({
      label:
        (seen.get(w.title) ?? 0) > 1
          ? `${w.title} (${STATS_DOMAIN_LABEL[w.domain]})`
          : w.title,
      value: w.entries,
    }));
  });
</script>

<div class="v2:gap-x-11 v2:gap-y-11 grid gap-3.5 lg:grid-cols-2">
  <StatsCard
    title={m.admin_catalogue_cache_title()}
    description={m.admin_catalogue_cache_desc()}>
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr
            class="border-border text-dim v2:font-sans v2:text-sm v2:normal-case border-b font-mono text-xs uppercase">
            <th class="px-2 py-1.5 text-left font-normal">
              {m.common_domain()}
            </th>
            <th class="px-2 py-1.5 text-right font-normal">
              {m.common_items()}
            </th>
            <th class="px-2 py-1.5 text-right font-normal">
              {m.admin_catalogue_table_stale()}
            </th>
            <th class="px-2 py-1.5 text-left font-normal">
              {m.admin_catalogue_table_trend()}
            </th>
          </tr>
        </thead>
        <tbody>
          {#each stats.byDomain as row (row.domain)}
            <tr class="border-border border-b last:border-0">
              <td class="px-2 py-2">
                <span
                  class="bg-surface-2 v2:bg-transparent v2:px-0 v2:font-sans v2:text-[0.9375rem] v2:font-semibold rounded px-1.5 py-0.5 font-mono text-xs"
                  style="color:{STATS_DOMAIN_COLOR_VAR[row.domain]}">
                  {STATS_DOMAIN_LABEL[row.domain]}
                </span>
              </td>
              <td
                class="v2:font-sans v2:text-[0.9375rem] px-2 py-2 text-right font-mono tabular-nums">
                {formatNumber(row.items)}
              </td>
              <!-- Only MEDIA has a refresh cron; the others have no notion of
                   staleness yet, hence the em dash rather than a fake 0 %. -->
              <td
                class="v2:font-sans v2:text-[0.9375rem] px-2 py-2 text-right font-mono tabular-nums">
                {row.stalePercent === null
                  ? m.admin_metric_no_sample()
                  : formatPercent(row.stalePercent)}
              </td>
              <td class="w-24 px-2 py-2">
                <Sparkline
                  points={row.growth}
                  color={STATS_DOMAIN_COLOR_VAR[row.domain]} />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-dim v2:text-sm v2:not-italic mt-2.5 text-xs italic">
      {m.admin_catalogue_detail_hint()}
      <a href="/app/admin/cache" class="link-accent not-italic">
        {m.admin_catalogue_cache_link()}
      </a>.
    </p>
  </StatsCard>

  <StatsCard
    title={m.admin_catalogue_popular_title()}
    description={m.admin_catalogue_popular_desc()}>
    <RankBars items={popularItems} />

    <div class="mt-3.5 grid grid-cols-2 gap-3">
      <StatFigure
        value={formatPercent(stats.sharedPercent)}
        label={m.admin_catalogue_shared_cache()} />
      <StatFigure
        value={formatNumber(stats.orphanCount)}
        label={m.admin_catalogue_orphans()} />
    </div>
  </StatsCard>
</div>
