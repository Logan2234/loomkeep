<script lang="ts">
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getBookStats,
    getGameStats,
    getMusicStats,
    getPodcastStats,
    getVideoStats,
  } from "#lib/api/stats.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { PILE_ENTRIES } from "#lib/library/pile.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatHours, formatNumber } from "#lib/ui/format.js";
  import type { StatsDomain } from "@loomkeep/shared/contracts";
  import { Domain } from "@loomkeep/shared/enums";

  // A domain in one figure, the way into its own tab.
  let {
    domain,
    breakdown,
    href,
  }: {
    domain: StatsDomain;
    breakdown: DomainStatusBreakdownDto | undefined;
    href: string;
  } = $props();

  const source = <T,>(
    key: readonly unknown[],
    fetch: () => Promise<T>,
    figure: (stats: T) => string,
    unit: () => string,
  ) => ({
    key,
    fetch: fetch as () => Promise<unknown>,
    figure: (stats: unknown) => figure(stats as T),
    unit,
  });

  // The queries of the tab it opens, which then shows at once: they cache the
  // API's answer, never what's drawn from it.
  const SOURCES: Record<StatsDomain, ReturnType<typeof source>> = {
    [Domain.MEDIA]: source(
      keys.stats.video(),
      getVideoStats,
      (stats) => formatHours(stats.totalMinutes),
      m.stats_card_media,
    ),
    [Domain.GAMES]: source(
      keys.stats.games(),
      getGameStats,
      (stats) => formatHours(stats.totalPlaytimeMinutes),
      m.stats_card_games,
    ),
    [Domain.BOOKS]: source(
      keys.stats.books(),
      getBookStats,
      (stats) => formatNumber(stats.pagesRead),
      m.stats_card_books,
    ),
    [Domain.MUSIC]: source(
      keys.stats.music(),
      getMusicStats,
      (stats) => formatHours(stats.listenDurationMin),
      m.stats_card_music,
    ),
    [Domain.PODCASTS]: source(
      keys.stats.podcasts(),
      getPodcastStats,
      (stats) => formatHours(stats.listenDurationMin),
      m.stats_card_music,
    ),
  };

  const statsQuery = createApiQuery(() => ({
    key: SOURCES[domain].key,
    fetch: SOURCES[domain].fetch,
  }));
  // Following a podcast is the point, finishing one the exception.
  const followed = $derived(domain === Domain.PODCASTS);
  const count = $derived(
    breakdown?.byStatus.find(
      (s) => s.bucket === (followed ? "IN_PROGRESS" : "DONE"),
    )?.count ?? 0,
  );
  const entries = $derived(PILE_ENTRIES[domain](count));
</script>

<a
  {href}
  class="group bg-surface hover:bg-hover flex items-center gap-4 rounded-[14px] px-4.5 py-4 transition-colors duration-150">
  <span
    class="grid h-11.5 w-11.5 shrink-0 place-items-center rounded-xl"
    style:color={DOMAINS[domain].accent}
    style:background="color-mix(in srgb, {DOMAINS[domain].accent} 20%, transparent)">
    <Icon name={DOMAINS[domain].icon} class="h-5.5 w-5.5" />
  </span>
  <span class="min-w-0 flex-1">
    <span class="text-dim block text-sm">{DOMAINS[domain].label}</span>
    <span class="flex flex-wrap items-baseline gap-x-1.5">
      {#if statsQuery.data}
        <span class="font-display text-xl font-extrabold">
          {SOURCES[domain].figure(statsQuery.data)}
        </span>
        <span class="text-soft">{SOURCES[domain].unit()}</span>
      {:else}
        <span class="skeleton my-1 h-5 w-32 rounded"></span>
      {/if}
    </span>
    <span class="text-dim block text-sm">
      {#if followed}
        {count === 1
          ? m.stats_card_followed_one({ entries })
          : m.stats_card_followed_many({ entries })}
      {:else}
        {count === 1
          ? m.stats_card_done_one({ entries })
          : m.stats_card_done_many({ entries })}
      {/if}
    </span>
  </span>
  <Icon
    name="chevron-right"
    class="text-dim h-4.5 w-4.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
</a>
