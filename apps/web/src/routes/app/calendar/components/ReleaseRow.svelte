<script lang="ts">
  import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
  import {
    calendarDetail,
    calendarHref,
    calendarPoster,
    calendarTitle,
    isReleaseReminder,
  } from "#lib/media/calendar-entry.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { joinMeta } from "#lib/ui/format.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { releaseKind } from "../calendar-days";
  import AlertBellButton from "./AlertBellButton.svelte";

  // One release of the V2 calendar. `large` is for what comes out today: its
  // cover in its own light.
  let {
    entry,
    date,
    large = false,
    busy,
    onToggleAlerts,
  }: {
    entry: CalendarEntryDto;
    /** Where the section doesn't say it. */
    date?: string;
    large?: boolean;
    busy: boolean;
    onToggleAlerts: () => void;
  } = $props();

  // A phone keeps one row per release, today's too.
  const big = $derived(large && !layout.compact);
  const title = $derived(calendarTitle(entry));
  const cover = $derived(calendarPoster(entry));
  const muted = $derived(entry.episodeAlertsMuted);
</script>

{#snippet poster()}
  <CoverFrame src={cover} class={big ? "rounded-xl" : "rounded-lg"}>
    <Poster src={cover} {title} alt="" caption={false} square={!!entry.album} />
  </CoverFrame>
{/snippet}

{#snippet bell()}
  <span class="relative z-1 shrink-0">
    <AlertBellButton
      movie={isReleaseReminder(entry)}
      {title}
      {muted}
      disabled={busy}
      onToggle={onToggleAlerts} />
  </span>
{/snippet}

{#snippet text()}
  <!-- Stretched over the row, which is the link; the bell sits above it. -->
  <a
    href={calendarHref(entry)}
    class="focus-visible:after:outline-accent block after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 {big
      ? 'font-display text-2xl leading-tight font-bold text-balance'
      : 'leading-snug font-semibold md:text-lg'}">
    {title}
  </a>
  <p class="text-soft {big ? 'mt-1' : 'max-md:text-sm'}">
    {calendarDetail(entry)}{#if entry.seasonFinale},
      <span class="text-accent font-semibold">
        {m.calendar_season_finale().toLocaleLowerCase()}
      </span>{/if}
  </p>
  {#if entry.episodeTitle || date}
    <p class="text-dim truncate text-sm">
      {joinMeta(entry.episodeTitle, date)}
    </p>
  {/if}
  {#if muted}
    <p class="text-dim text-sm md:hidden">{m.calendar_alerts_muted()}</p>
  {:else if entry.episodesBehind > 0}
    <p class="text-accent text-sm font-semibold">
      {entry.episodesBehind === 1
        ? m.calendar_catch_up_one()
        : m.calendar_catch_up({ count: entry.episodesBehind })}
    </p>
  {/if}
{/snippet}

{#if big}
  <article class="group relative isolate flex items-end gap-5">
    <div
      class="relative w-33 shrink-0 transition-opacity duration-150 {muted
        ? 'opacity-55'
        : ''}">
      {#if cover}
        <img
          src={cover}
          alt=""
          aria-hidden="true"
          class="absolute inset-0 -z-1 h-full w-full scale-105 object-cover opacity-50 blur-2xl saturate-150" />
      {/if}
      {@render poster()}
    </div>
    <div class="min-w-0 flex-1">
      <p class="text-dim text-sm">{releaseKind(entry)}</p>
      {@render text()}
      <div class="mt-2 -ml-2.5 flex items-center gap-1">
        {@render bell()}
        {#if muted}
          <span class="text-dim text-sm">{m.calendar_alerts_muted()}</span>
        {/if}
      </div>
    </div>
  </article>
{:else}
  <div class="group relative isolate flex items-center gap-3.5 py-2 md:gap-4.5">
    <div
      class="w-12 shrink-0 transition-opacity duration-150 md:w-14 {muted
        ? 'opacity-55'
        : ''}">
      {@render poster()}
    </div>
    <div class="min-w-0 flex-1">{@render text()}</div>
    <span class="text-dim shrink-0 text-sm max-md:hidden">
      {muted ? m.calendar_alerts_muted() : releaseKind(entry)}
    </span>
    {@render bell()}
  </div>
{/if}
