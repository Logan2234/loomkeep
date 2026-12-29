<script lang="ts">
  import { calendarItemId, calendarPoster } from "#lib/media/calendar-entry.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatDate } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import type { CalendarDay } from "../calendar-days";

  // The next seven days, each in the light of what comes out on it. A day
  // leads to its section below. Too tall to stay in sight on a phone, it gives
  // way there to a thin row of the same days once scrolled past.
  let {
    days,
    shownDay,
    dayId,
    dayLabel,
  }: {
    days: CalendarDay[];
    /** The section being read, lit in the thin row. */
    shownDay: string | null;
    dayId: (day: CalendarDay) => string;
    dayLabel: (day: CalendarDay) => string;
  } = $props();

  const COVERS = 3;
  const reduced = prefersReducedMotion();

  let strip = $state<HTMLElement>();
  let passed = $state(false);
  $effect(() => {
    if (!strip || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      passed = !entry.isIntersecting && entry.boundingClientRect.top < 0;
    });
    observer.observe(strip);
    return () => observer.disconnect();
  });

  const weekday = (day: CalendarDay) =>
    formatDate(day.date, { weekday: "short" }).replace(".", "");

  function label(day: CalendarDay): string {
    const count = day.items.length;
    if (count === 0) return m.calendar_strip_none({ day: dayLabel(day) });
    if (count === 1) return m.calendar_strip_one({ day: dayLabel(day) });
    return m.calendar_strip_many({ day: dayLabel(day), count });
  }

  const coversOf = (day: CalendarDay) =>
    day.items.flatMap((entry) => {
      const url = calendarPoster(entry);
      return url
        ? [{ key: calendarItemId(entry), url, square: !!entry.album }]
        : [];
    });
</script>

{#if layout.compact && passed}
  <!-- Under the title's own bar. -->
  <nav
    aria-label={m.calendar_week_strip()}
    class="border-border bg-bg/95 fixed inset-x-0 top-[calc(env(safe-area-inset-top)+3rem)] z-20 grid grid-cols-7 gap-1 border-b px-3 py-1.5 backdrop-blur"
    transition:fade={{ duration: reduced ? 0 : 150 }}>
    {#each days as day (day.key)}
      {@const filled = day.items.length > 0}
      <svelte:element
        this={filled ? "a" : "div"}
        href={filled ? `#${dayId(day)}` : undefined}
        role={filled ? undefined : "img"}
        aria-label={label(day)}
        aria-current={shownDay === dayId(day) ? "true" : undefined}
        class="flex h-10 flex-col items-center justify-center rounded-lg text-xs leading-tight font-semibold transition-colors {shownDay ===
        dayId(day)
          ? 'bg-btn text-btn-fg'
          : filled
            ? 'text-soft'
            : 'text-dim font-normal'}">
        <span class="first-letter:uppercase">{weekday(day)}</span>
        <b class="text-sm">{day.date.getDate()}</b>
      </svelte:element>
    {/each}
  </nav>
{/if}

<!-- The room there is, not the screen: a pinned sidebar takes a third of a
     tablet's. -->
<div class="@container">
  <nav
    bind:this={strip}
    aria-label={m.calendar_week_strip()}
    class="-mx-2 grid grid-cols-7 gap-1 @min-[36rem]:mx-0 @min-[36rem]:gap-2.5">
    {#each days as day (day.key)}
      {@const filled = day.items.length > 0}
      {@const covers = coversOf(day)}
      <!-- A day with nothing has no section to jump to. -->
      <svelte:element
        this={filled ? "a" : "div"}
        href={filled ? `#${dayId(day)}` : undefined}
        role={filled ? undefined : "img"}
        aria-label={label(day)}
        class="bg-surface relative isolate flex min-h-26 flex-col items-center overflow-hidden rounded-xl px-1 py-2.5 inset-ring-[1.5px] transition-[box-shadow,transform] duration-200 @min-[36rem]:min-h-40 @min-[36rem]:items-start @min-[36rem]:rounded-2xl @min-[36rem]:p-3.5 {day.offset ===
        0
          ? 'inset-ring-accent'
          : 'inset-ring-transparent'} {filled
          ? 'active:scale-[0.97]'
          : 'text-dim'}">
        {#if covers.length > 0}
          <img
            src={covers[0].url}
            alt=""
            aria-hidden="true"
            class="absolute inset-x-[-10%] bottom-[-25%] -z-1 h-[85%] w-[120%] max-w-none object-cover opacity-30 blur-2xl saturate-150" />
        {/if}
        <span
          class="flex flex-col items-center text-xs leading-tight font-semibold @min-[36rem]:flex-row @min-[36rem]:items-baseline @min-[36rem]:gap-1.5 @min-[36rem]:text-sm {day.offset ===
          0
            ? 'text-accent'
            : ''}">
          <span class="first-letter:uppercase">
            {weekday(day)}
          </span>
          <b class="font-display text-xl font-bold">{day.date.getDate()}</b>
        </span>
        <span class="mt-auto flex items-end pt-2 @min-[36rem]:hidden">
          {#if covers.length > 0}
            <img
              src={covers[0].url}
              alt=""
              class="w-7 rounded object-cover {covers[0].square
                ? 'aspect-square'
                : 'aspect-2/3'}" />
          {/if}
        </span>
        {#if day.items.length > 1}
          <span class="text-soft text-xs @min-[36rem]:hidden">
            {day.items.length}
          </span>
        {/if}
        <span
          class="mt-auto flex w-full items-end @max-[36rem]:hidden {covers.length >
          2
            ? '-space-x-5'
            : 'gap-1.5'}">
          {#each covers.slice(0, COVERS) as cover, i (`${i}:${cover.key}`)}
            <img
              src={cover.url}
              alt=""
              class="w-12 min-w-0 rounded-[5px] object-cover shadow-md shadow-black/40 {cover.square
                ? 'aspect-square'
                : 'aspect-2/3'}" />
          {/each}
          {#if day.items.length > COVERS}
            <span class="text-soft pl-7 text-sm font-semibold">
              {m.calendar_strip_more({ count: day.items.length - COVERS })}
            </span>
          {/if}
        </span>
      </svelte:element>
    {/each}
  </nav>
</div>
