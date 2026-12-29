<script lang="ts">
  import { getCalendar } from "#lib/api/client.js";
  import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    calendarCode,
    calendarDayIso,
    calendarItemId,
    isReleaseReminder,
  } from "#lib/media/calendar-entry.js";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { orderedDomains } from "#lib/work/domain-availability.js";
  import { SvelteSet } from "svelte/reactivity";
  import { createCalendarAlerts } from "../calendar-alerts.svelte";
  import {
    type CalendarDay,
    type CalendarFilter,
    calendarPlan,
    groupByDay,
    matchesFilter,
    matchesFilters,
    WEEK_DAYS,
  } from "../calendar-days";
  import ReleaseRow from "./ReleaseRow.svelte";
  import WeekStrip from "./WeekStrip.svelte";

  // The "My calendar": the week in covers, today's releases in large,
  // then the days one by one, and what is further away in two stretches.
  const calendarQuery = createApiQuery(() => ({
    key: keys.calendar.upcoming(),
    fetch: getCalendar,
  }));
  const entries = $derived(calendarQuery.data ?? []);
  const alerts = createCalendarAlerts();

  const FILTER_LABEL: Record<CalendarFilter, () => string> = {
    series: m.calendar_filter_series,
    anime: m.calendar_filter_anime,
    movie: m.media_movies,
    game: m.common_Games,
    album: m.common_Music,
    muted: m.calendar_alerts_muted,
  };
  const FILTER_ICON: Record<CalendarFilter, IconName> = {
    series: "tv",
    anime: "sparkles",
    movie: "clapperboard",
    game: "gamepad",
    album: "music",
    muted: "bell-off",
  };
  const DOMAIN_FILTERS: Partial<Record<string, CalendarFilter[]>> = {
    MEDIA: ["series", "anime", "movie"],
    GAMES: ["game"],
    MUSIC: ["album"],
  };

  // Only what the calendar holds: a filter that would empty it isn't offered.
  const offered = $derived(
    [
      ...orderedDomains(auth.user?.domainOrder).flatMap(
        (domain) => DOMAIN_FILTERS[domain] ?? [],
      ),
      "muted" as const,
    ].filter((filter) => entries.some((e) => matchesFilter(e, filter))),
  );
  const filters = new SvelteSet<CalendarFilter>();

  function toggleFilter(filter: CalendarFilter) {
    if (filters.has(filter)) filters.delete(filter);
    else filters.add(filter);
  }

  const days = $derived(
    groupByDay(entries.filter((e) => matchesFilters(e, filters))),
  );
  const week = $derived(days.slice(0, WEEK_DAYS));
  const plan = $derived(calendarPlan(days));
  const weekCount = $derived(
    week.reduce((sum, day) => sum + day.items.length, 0),
  );
  const isEmpty = $derived(days.every((day) => day.items.length === 0));

  let shownDay = $state<string | null>(null);
  let sections = $state<HTMLElement>();

  // The day being read: whichever crosses a band in the upper part of the
  // screen.
  $effect(() => {
    void plan;
    if (!sections || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (crossings) => {
        for (const { isIntersecting, target } of crossings) {
          if (isIntersecting) shownDay = target.id;
        }
      },
      { rootMargin: "-25% 0px -65% 0px" },
    );
    for (const section of sections.querySelectorAll("section[id]")) {
      observer.observe(section);
    }
    return () => observer.disconnect();
  });

  const capitalize = (text: string) =>
    text.charAt(0).toUpperCase() + text.slice(1);

  function dayName(day: CalendarDay): string {
    if (day.offset === 0) return m.common_today();
    if (day.offset === 1) return m.common_tomorrow();
    return capitalize(formatDate(day.date, { weekday: "long" }));
  }

  // The weekday is only missing from "today" and "tomorrow".
  const dayDate = (day: CalendarDay) =>
    formatDate(day.date, {
      weekday: day.offset < 2 ? "short" : undefined,
      day: "numeric",
      month: "short",
    });

  const releaseDate = (entry: CalendarEntryDto) =>
    capitalize(
      formatDate(
        calendarDayIso(entry),
        entry.releasePrecision === "MONTH"
          ? { month: "long" }
          : { weekday: "long", day: "numeric", month: "long" },
      ),
    );

  const dayId = (day: CalendarDay) => `calendar-${day.key}`;
  const rowKey = (entry: CalendarEntryDto) =>
    calendarItemId(entry) + calendarCode(entry);
</script>

{#snippet rows(items: CalendarEntryDto[], dated = false)}
  {#each items as entry (rowKey(entry))}
    <ReleaseRow
      {entry}
      date={dated ? releaseDate(entry) : undefined}
      busy={alerts.busy}
      onToggleAlerts={() => alerts.toggle(entry)} />
  {/each}
{/snippet}

{#snippet stretch(id: string, title: string, items: CalendarEntryDto[])}
  {#if items.length > 0}
    <section
      aria-labelledby="{id}-title"
      class="md:flex md:flex-wrap md:gap-x-7">
      <h2
        id="{id}-title"
        class="font-display text-xl leading-tight font-bold max-md:mb-1.5 md:w-[11.25rem] md:pt-3.5">
        {title}
      </h2>
      <div class="min-w-0 flex-1 md:basis-80">{@render rows(items, true)}</div>
    </section>
  {/if}
{/snippet}

{#if calendarQuery.error}
  <Banner variant="error">{calendarQuery.error}</Banner>
{:else if calendarQuery.loading}
  <div aria-hidden="true">
    <div class="skeleton h-6 w-64 rounded"></div>
    <div class="-mx-2 mt-5 grid grid-cols-7 gap-1 md:mx-0 md:gap-2.5">
      {#each { length: WEEK_DAYS } as _, i (i)}
        <div class="skeleton h-26 rounded-xl md:h-40 md:rounded-2xl"></div>
      {/each}
    </div>
    <div class="mt-9 flex flex-col gap-5">
      {#each { length: 4 } as _, i (i)}
        <div class="flex items-center gap-4.5">
          <div class="skeleton h-21 w-14 rounded-lg"></div>
          <div class="flex-1">
            <div class="skeleton h-5 w-40 rounded"></div>
            <div class="skeleton mt-2 h-4 w-56 rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  </div>
{:else if entries.length === 0}
  <EmptyState art="calendar">{m.calendar_no_episodes()}</EmptyState>
{:else}
  <div
    class="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-5">
    <p class="font-semibold" aria-live="polite">
      {weekCount === 0
        ? m.calendar_week_none()
        : weekCount === 1
          ? m.calendar_week_one()
          : m.calendar_week_many({ count: weekCount })}
    </p>
    {#if offered.length > 1}
      <div
        class="no-scrollbar -mx-5 flex gap-0.5 overflow-x-auto px-2 py-1 md:mx-0 md:-mr-3 md:flex-wrap md:px-0"
        role="group"
        aria-label={m.calendar_filter_label()}>
        <button
          type="button"
          class="chip shrink-0 {filters.size === 0 ? 'chip-on' : ''}"
          aria-pressed={filters.size === 0}
          onclick={() => filters.clear()}>
          {m.search_tab_all()}
        </button>
        {#each offered as filter (filter)}
          <button
            type="button"
            class="chip inline-flex shrink-0 items-center gap-1.5 {filters.has(
              filter,
            )
              ? 'chip-on'
              : ''}"
            aria-pressed={filters.has(filter)}
            onclick={() => toggleFilter(filter)}>
            <Icon name={FILTER_ICON[filter]} class="h-4.5 w-4.5" />
            {FILTER_LABEL[filter]()}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="mt-4 mb-9 md:mb-10">
    <WeekStrip
      days={week}
      {shownDay}
      {dayId}
      dayLabel={(day) => `${dayName(day)}, ${dayDate(day)}`} />
  </div>

  {#if isEmpty}
    <EmptyState>{m.calendar_filter_empty()}</EmptyState>
  {:else}
    <div bind:this={sections} class="flex flex-col gap-7">
      {#if plan.today}
        {@const day = plan.today}
        <section
          id={dayId(day)}
          aria-labelledby="{dayId(day)}-title"
          class="scroll-mt-30 md:mb-4 md:scroll-mt-8">
          <h2
            id="{dayId(day)}-title"
            class="font-display flex items-baseline gap-2.5 text-xl font-bold max-md:mb-1.5 md:mb-5 md:text-2xl">
            <!-- "Tonight" is when episodes air; a film or a game is out all
                 day. -->
            {day.items.some((e) => !isReleaseReminder(e))
              ? m.calendar_tonight()
              : m.common_today()}
            <span class="text-dim font-sans text-sm font-normal">
              {dayDate(day)}
            </span>
          </h2>
          <div class="md:grid md:gap-x-9 md:gap-y-10 lg:grid-cols-2">
            {#each day.items as entry (rowKey(entry))}
              <ReleaseRow
                {entry}
                large
                busy={alerts.busy}
                onToggleAlerts={() => alerts.toggle(entry)} />
            {/each}
          </div>
        </section>
      {/if}

      {#each plan.week as day (day.key)}
        <section
          id={dayId(day)}
          aria-labelledby="{dayId(day)}-title"
          class="scroll-mt-30 md:flex md:scroll-mt-8 md:flex-wrap md:gap-x-7">
          <div
            class="flex items-baseline gap-2.5 max-md:mb-1.5 md:block md:w-[11.25rem] md:pt-3.5">
            <h2
              id="{dayId(day)}-title"
              class="font-display text-xl leading-tight font-bold">
              {dayName(day)}
            </h2>
            <span class="text-dim text-sm">{dayDate(day)}</span>
          </div>
          <div class="min-w-0 flex-1 md:basis-80">
            {@render rows(day.items)}
          </div>
        </section>
      {/each}

      {@render stretch(
        "calendar-next-week",
        m.calendar_next_week(),
        plan.nextWeek,
      )}
      {@render stretch("calendar-later", m.common_later(), plan.later)}
    </div>
  {/if}
{/if}
