<script lang="ts">
  import { DOMAINS } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import {
    MEDIA_FILTER_STATUSES,
    type StatsDomain,
  } from "@loomkeep/shared/contracts";
  import { BookStatus, GameStatus, MusicStatus } from "@loomkeep/shared/enums";

  // Guard state for sparse opt-in data (possession breakdown today; any
  // future stat below its own data floor can reuse this). Renders instead of
  // a near-empty/misleading chart.
  let {
    renseignedRatio,
    message = m.stats_ownership_required(),
    domain,
  }: {
    renseignedRatio: number;
    message?: string;
    /** V2: links to that library's works still to fill in. */
    domain?: StatsDomain;
  } = $props();

  const v2 = isUiV2();
  const pct = $derived(Math.round(renseignedRatio * 100));
  // All of them: a library page leaves the finished works out unpicked.
  const STATUSES: Record<StatsDomain, readonly string[]> = {
    MEDIA: MEDIA_FILTER_STATUSES,
    GAMES: Object.values(GameStatus),
    BOOKS: Object.values(BookStatus),
    MUSIC: Object.values(MusicStatus),
  };
  const FILL: Record<StatsDomain, () => string> = {
    MEDIA: m.stats_fill_media,
    GAMES: m.stats_fill_games,
    BOOKS: m.stats_fill_books,
    MUSIC: m.stats_fill_music,
  };
</script>

{#if v2}
  <div class="bg-surface rounded-2xl px-5.5 py-5">
    <p class="font-semibold">{m.stats_insufficient_title()}</p>
    <p class="text-soft mt-1 mb-4 text-[0.9375rem] leading-relaxed">
      {m.stats_insufficient_body()}
    </p>
    <ProgressBar value={pct} label={m.stats_insufficient_title()} />
    <p class="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
      <span class="text-soft">
        {m.stats_insufficient_percent({ percent: pct })}
      </span>
      {#if domain}
        <a
          href={`${DOMAINS[domain].href}?status=${STATUSES[domain].join(",")}&ownership=NONE`}
          class="link-accent font-semibold">
          {FILL[domain]()}
        </a>
      {/if}
    </p>
  </div>
{:else}
  <div
    class="bg-surface-2 border-border flex flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center">
    <p class="font-display text-sm font-bold">{m.stats_insufficient_data()}</p>
    <p class="text-dim text-xs">
      {message}
      {#if pct > 0}
        {m.stats_supplied_percent({ percent: pct })}
      {/if}
    </p>
  </div>
{/if}
