<script lang="ts">
  import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { getCalendar } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    calendarCode,
    calendarDayIso,
    calendarHref,
    calendarItemId,
    calendarPoster,
    calendarTitle,
  } from "#lib/media/calendar-entry.js";
  import { formatDate } from "#lib/ui/format.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, rowsLayout, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.thisWeek;

  const calendarQuery = createApiQuery(() => ({
    key: keys.calendar.upcoming(),
    fetch: getCalendar,
    enabled: !!auth.user,
  }));

  // A V2 row is a little shorter: its cover is.
  const rows = $derived(
    rowsLayout(bodyOf(size), isUiV2() ? { rowHeight: 46 } : undefined),
  );
  const shown = $derived((calendarQuery.data ?? []).slice(0, rows.count));
  const filled = $derived(shown.length === rows.count);

  const WEEKDAY_SHORT: Intl.DateTimeFormatOptions = { weekday: "short" };
  const DAY_MONTH: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
  };
  // A tall widget reaches past this week, where a weekday alone would be
  // ambiguous.
  function dayShort(entry: CalendarEntryDto): string {
    const iso = calendarDayIso(entry);
    const day = new Date(iso);
    day.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000);
    if (diff === 0) return m.common_today_short();
    if (diff === 1) return m.common_tomorrow();
    return formatDate(iso, diff < 7 ? WEEKDAY_SHORT : DAY_MONTH);
  }
  const keyOf = (e: CalendarEntryDto) => calendarItemId(e) + calendarCode(e);
</script>

<WidgetShell
  icon={def.icon}
  title={def.title()}
  href="/app/calendar"
  linkLabel={m.common_calendar()}>
  {#if calendarQuery.loading}
    <div class="space-y-2">
      {#each { length: Math.min(rows.count, 4) } as _, i (i)}
        <div class="flex h-12 items-center gap-3">
          <div class="skeleton h-12 w-8 shrink-0 rounded-md"></div>
          <div class="skeleton h-3 w-3/5 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if shown.length > 0}
    <!-- Like PosterRail's rows: filled, they share the leftover height. -->
    <ul
      class="grid gap-x-4 {filled ? 'h-full' : ''}"
      style:grid-template-columns={`repeat(${rows.columns}, minmax(0, 1fr))`}
      style:grid-template-rows={filled
        ? `repeat(${rows.count / rows.columns}, minmax(${isUiV2() ? "2.75rem" : "3.5rem"}, 1fr))`
        : undefined}>
      {#each shown as e (keyOf(e))}
        <li class="border-border v2:border-0 border-b last:border-b-0">
          <a
            href={calendarHref(e)}
            class="v2:min-h-11 flex h-full min-h-14 items-center gap-3">
            <div class="v2:w-7 w-8 shrink-0 overflow-hidden rounded-md">
              <Poster
                src={calendarPoster(e)}
                title={calendarTitle(e)}
                square={!!e.album}
                alt="" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="font-display truncate text-sm font-semibold">
                {calendarTitle(e)}
              </p>
              <p class="timecode text-xs">{calendarCode(e)}</p>
            </div>
            <span
              class="border-accent/40 text-accent timecode v2:text-soft v2:border-0 v2:px-0 v2:text-sm shrink-0 rounded-md border px-1.5 py-0.5 text-[0.65rem]">
              {dayShort(e)}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="v2:items-start flex h-full items-center">
      <EmptyState compact art="calendar">
        {m.home_nothing_this_week()}
      </EmptyState>
    </div>
  {/if}
</WidgetShell>
