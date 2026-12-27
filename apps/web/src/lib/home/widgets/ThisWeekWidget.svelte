<script lang="ts">
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { getCalendar } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, rowsLayout, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import WeekDays from "./WeekDays.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.thisWeek;

  const calendarQuery = createApiQuery(() => ({
    key: keys.calendar.upcoming(),
    fetch: getCalendar,
    enabled: !!auth.user,
  }));

  const rows = $derived(rowsLayout(bodyOf(size)));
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
  {:else if calendarQuery.data?.length}
    <WeekDays entries={calendarQuery.data} body={bodyOf(size)} />
  {:else}
    <div class="flex h-full items-start">
      <EmptyState compact art="calendar">
        {m.home_nothing_this_week()}
      </EmptyState>
    </div>
  {/if}
</WidgetShell>
