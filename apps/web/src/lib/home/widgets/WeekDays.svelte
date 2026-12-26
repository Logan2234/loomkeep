<script lang="ts">
  import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import {
    calendarCode,
    calendarDayIso,
    calendarHref,
    calendarItemId,
    calendarPoster,
    calendarTitle,
  } from "#lib/media/calendar-entry.js";
  import { m } from "#lib/paraglide/messages.js";
  import { DAY_MS } from "#lib/ui/date.js";
  import { formatDate } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";

  // The V2's « Cette semaine »: the days first. Seven columns when it is wide,
  // a date tile per day otherwise, one line per release when it is low.
  let { entries, body }: { entries: CalendarEntryDto[]; body: BoxSize } =
    $props();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startOf = (entry: CalendarEntryDto) => {
    const day = new Date(calendarDayIso(entry));
    day.setHours(0, 0, 0, 0);
    return day.getTime();
  };
  const keyOf = (e: CalendarEntryDto) => calendarItemId(e) + calendarCode(e);
  const weekday = (day: number) =>
    formatDate(new Date(day), { weekday: "short" });

  const byDay = $derived.by(() => {
    const days = new Map<number, CalendarEntryDto[]>();
    for (const entry of entries) {
      const day = startOf(entry);
      const list = days.get(day);
      if (list) list.push(entry);
      else days.set(day, [entry]);
    }
    return days;
  });

  const wide = $derived(body.width >= 640 && body.height >= 160);
  const low = $derived(body.height < 130);

  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(today);
    day.setDate(day.getDate() + i);
    return day.getTime();
  });

  const LINE = 40;
  const lines = $derived(
    entries.slice(0, Math.max(1, Math.floor((body.height + 6) / LINE))),
  );

  // Whole days, as many as fit: a day is as tall as its tile, or its lines.
  const TILE = 50;
  const TEXT = 23;
  const GAP = 12;
  const days = $derived.by(() => {
    const shown: { day: number; entries: CalendarEntryDto[]; more: number }[] =
      [];
    let left = body.height;
    for (const [day, list] of byDay) {
      const room = Math.max(1, Math.floor(left / TEXT));
      const kept = list.slice(0, list.length > room ? room - 1 : room);
      const height = Math.max(TILE, Math.min(list.length, room) * TEXT);
      if (left < TILE || kept.length === 0) break;
      shown.push({ day, entries: kept, more: list.length - kept.length });
      left -= height + GAP;
    }
    return shown;
  });
  const isToday = (day: number) => day === today.getTime();
  const dayName = (day: number) =>
    isToday(day)
      ? m.common_today_short()
      : day - today.getTime() < 7 * DAY_MS
        ? `${weekday(day)} ${new Date(day).getDate()}`
        : formatDate(new Date(day), { day: "numeric", month: "short" });

  const COVERS = 2;
  // Within its column, the second cover stepping out by OFFSET.
  const OFFSET = 14;
  const columnRoom = $derived((body.width - 6 * 10) / 7 - 20);
  const heightOf = (stacked: boolean) =>
    Math.min(
      114,
      body.height - 66,
      (columnRoom - (stacked ? OFFSET : 0)) * 1.5,
    );
</script>

{#if wide}
  <ol class="grid h-full grid-cols-7 gap-2.5">
    {#each week as day (day)}
      {@const list = byDay.get(day) ?? []}
      <li
        class="flex min-w-0 flex-col rounded-[13px] px-2.5 py-2 {isToday(day)
          ? 'bg-btn/15'
          : 'bg-hover'}">
        <p class="mb-2 truncate text-sm">
          <b class="first-letter:uppercase {isToday(day) ? 'text-accent' : ''}">
            {weekday(day)}
          </b>
          <span class="text-soft">{new Date(day).getDate()}</span>
        </p>
        {#if list.length > 0}
          <div class="relative" style:height={`${heightOf(false) + 14}px`}>
            {#each list.slice(0, COVERS) as entry, i (keyOf(entry))}
              <a
                href={calendarHref(entry)}
                aria-label="{calendarTitle(entry)} {calendarCode(entry)}"
                title="{calendarTitle(entry)} {calendarCode(entry)}"
                class="absolute overflow-hidden rounded-lg shadow-[0_3px_12px_rgb(0_0_0/0.45)] transition-transform duration-200 hover:z-1 hover:-translate-y-1 focus-visible:z-1 motion-reduce:transition-none"
                style:left={`${i * OFFSET}px`}
                style:top={`${i * 11}px`}
                style:width={`${(heightOf(list.length > 1) * 2) / 3}px`}>
                <Poster
                  src={calendarPoster(entry)}
                  title={calendarTitle(entry)}
                  square={!!entry.album}
                  alt="" />
              </a>
            {/each}
          </div>
          <p class="mt-auto truncate text-[0.84375rem]">
            {#if list.length === 1}
              <b>{calendarCode(list[0]) || calendarTitle(list[0])}</b>
            {:else if list.length > COVERS}
              {m.home_week_more({ count: list.length - COVERS })}
            {/if}
          </p>
        {:else}
          <p class="text-dim text-[0.84375rem]">{m.home_week_nothing()}</p>
        {/if}
      </li>
    {/each}
  </ol>
{:else if low}
  <ul class="flex flex-col gap-1.5">
    {#each lines as entry (keyOf(entry))}
      {@const day = startOf(entry)}
      <li>
        <a
          href={calendarHref(entry)}
          class="group flex h-8.5 items-center gap-3">
          <span
            class="w-15.5 shrink-0 rounded-[9px] py-1 text-center text-sm font-semibold {isToday(
              day,
            )
              ? 'bg-btn text-btn-fg'
              : 'bg-surface-2'}">
            {dayName(day)}
          </span>
          <b
            class="group-hover:text-accent min-w-0 flex-1 truncate text-[0.96875rem] transition-colors duration-150">
            {calendarTitle(entry)}
          </b>
          <span class="text-soft shrink-0 text-sm">{calendarCode(entry)}</span>
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <ul class="flex flex-col gap-3">
    {#each days as { day, entries: list, more } (day)}
      <li class="flex items-center gap-3.5">
        <span
          class="w-11.5 shrink-0 self-start rounded-xl pt-1 pb-1.5 text-center {isToday(
            day,
          )
            ? 'bg-btn text-btn-fg'
            : 'bg-surface-2'}">
          <span class="block text-[0.78125rem] leading-4 font-semibold">
            {isToday(day) ? m.common_today_short() : weekday(day)}
          </span>
          <b class="font-display block text-xl leading-5.5">
            {new Date(day).getDate()}
          </b>
        </span>
        <ul class="min-w-0 flex-1">
          {#each list as entry (keyOf(entry))}
            <li>
              <a
                href={calendarHref(entry)}
                class="group flex items-baseline gap-2 leading-5.75">
                <b
                  class="group-hover:text-accent truncate text-[0.96875rem] transition-colors duration-150">
                  {calendarTitle(entry)}
                </b>
                <span class="text-soft shrink-0 text-sm">
                  {calendarCode(entry)}
                </span>
              </a>
            </li>
          {/each}
          {#if more > 0}
            <li class="text-soft text-sm leading-5.75">
              {m.home_week_more({ count: more })}
            </li>
          {/if}
        </ul>
      </li>
    {/each}
  </ul>
{/if}
