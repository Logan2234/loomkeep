<script lang="ts">
  import type { LeaderboardEntryDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { levelForXp, profilePath } from "@loomkeep/shared/rules";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import { viewerStanding } from "../standing";
  import Podium from "./Podium.svelte";

  let {
    entries,
    outsideTop,
  }: {
    entries: LeaderboardEntryDto[];
    /** The viewer's own row, past the end of the list. */
    outsideTop: LeaderboardEntryDto | null;
  } = $props();

  const PODIUM = 3;
  const best = $derived(entries[0]?.xp ?? 0);
  const standing = $derived(viewerStanding(entries, outsideTop));
  const reduced = prefersReducedMotion();
</script>

{#snippet row(entry: LeaderboardEntryDto, tied: boolean)}
  <a
    href={profilePath(entry.username)}
    class="-mx-3.5 grid grid-cols-[2.25rem_auto_minmax(0,1fr)_auto] items-center gap-x-3.5 rounded-xl px-3.5 py-2.5 transition-colors duration-150 {entry.isViewer
      ? 'bg-btn/13 hover:bg-btn/18'
      : 'hover:bg-hover'}">
    <span
      class="font-display text-center text-xl font-bold {entry.isViewer
        ? 'text-accent'
        : 'text-dim'}">
      {tied ? "–" : entry.rank}
    </span>
    <Avatar seed={entry.username} url={entry.avatarUrl} size={44} />
    <span class="min-w-0">
      <span class="flex items-baseline gap-1.5">
        <b class="truncate font-semibold">{entry.displayName}</b>
        {#if entry.isViewer}
          <span class="text-dim text-sm">{m.common_you()}</span>
        {/if}
      </span>
      <span class="text-dim block text-sm">
        {m.common_level()}
        {levelForXp(entry.totalXp)}
      </span>
      <span
        class="bg-surface-2 mt-1.5 block h-1 overflow-hidden rounded-full"
        aria-hidden="true">
        <span
          class="block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none {entry.isViewer
            ? 'bg-accent'
            : 'bg-fg/32'}"
          style:width={`${best > 0 ? (entry.xp / best) * 100 : 0}%`}></span>
      </span>
    </span>
    <span class="text-right whitespace-nowrap">
      <b class="text-lg font-bold tabular-nums">
        {m.gamification_podium_xp({ xp: formatNumber(entry.xp) })}
      </b>
    </span>
  </a>
{/snippet}

<Podium entries={entries.slice(0, PODIUM)} />

{#if standing}
  <p class="mt-4 text-lg">
    <b class="font-semibold">
      {standing.rank === 1
        ? m.gamification_standing_first()
        : m.gamification_standing({ rank: formatNumber(standing.rank) })}
    </b>
    {#if standing.rival && standing.gap > 0}
      <span class="text-soft">
        {(standing.rank === 1
          ? m.gamification_standing_ahead
          : m.gamification_standing_behind)({
          xp: formatNumber(standing.gap),
          name: standing.rival,
        })}
      </span>
    {/if}
  </p>
{/if}

<ol class="mt-3 flex flex-col">
  {#each entries.slice(PODIUM) as entry, i (entry.id)}
    <li
      animate:flip={{ duration: reduced ? 0 : 200 }}
      in:fade|global={{ duration: reduced ? 0 : 120 }}>
      {@render row(entry, entries[i + PODIUM - 1].rank === entry.rank)}
    </li>
  {/each}
</ol>
{#if outsideTop}
  <div class="border-border mt-3 border-t border-dashed pt-3">
    {@render row(outsideTop, false)}
  </div>
{/if}
