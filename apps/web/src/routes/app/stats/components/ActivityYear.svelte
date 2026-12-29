<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getActivityYear } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { StatsDomainChoice } from "#lib/stats/stats-domain.js";
  import YearHeatmap from "#lib/stats/YearHeatmap.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";

  let { domain }: { domain: StatsDomainChoice } = $props();

  const yearQuery = createApiQuery(() => ({
    key: keys.stats.year(domain),
    fetch: () => getActivityYear(domain),
  }));
  const days = $derived(yearQuery.data ?? []);
</script>

<!-- Sessions are optional: a domain where none is logged has no calendar. -->
{#if days.some((day) => day.count > 0)}
  <SideBlock title={m.stats_year()}>
    <YearHeatmap {days} />
  </SideBlock>
{/if}
