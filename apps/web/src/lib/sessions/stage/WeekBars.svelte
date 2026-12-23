<script lang="ts">
  import { formatDate } from "#lib/ui/format.js";
  import type { SessionWeek } from "./week";

  // The last seven days, one bar each: a flat line for a day without a
  // session, what it adds up to above the bar on hover.
  let { days, tall = false }: { days: SessionWeek["days"]; tall?: boolean } =
    $props();

  const longest = $derived(Math.max(1, ...days.map((d) => d.value)));
  const noon = (date: string) => `${date}T12:00:00.000Z`;

  let grown = $state(false);
  $effect(() => {
    const frame = requestAnimationFrame(() => (grown = true));
    return () => cancelAnimationFrame(frame);
  });
</script>

<ul class="grid grid-cols-7 gap-2.5">
  {#each days as day (day.date)}
    {@const empty = day.value === 0}
    <li class="group min-w-0 text-center">
      <span
        class="flex flex-col items-center justify-end {tall ? 'h-25' : 'h-21'}"
        aria-hidden="true">
        {#if !empty}
          <span
            class="text-soft pb-1 text-xs whitespace-nowrap tabular-nums opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            {day.label}
          </span>
        {/if}
        <span
          class="bar w-full rounded-md {empty ? 'bg-(--rail)' : 'bg-btn'}"
          style:height={empty
            ? "4px"
            : grown
              ? `${Math.max(14, (day.value / longest) * 78)}%`
              : "4px"}></span>
      </span>
      <span class="text-dim mt-1.5 block truncate text-xs">
        <span aria-hidden="true">
          {formatDate(noon(day.date), { weekday: "short", timeZone: "UTC" })}
        </span>
        <span class="sr-only">
          {formatDate(noon(day.date), {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}, {day.label}
        </span>
      </span>
    </li>
  {/each}
</ul>

<style>
  .bar {
    transition: height 450ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      transition: none;
    }
  }
</style>
