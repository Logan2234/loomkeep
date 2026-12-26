<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import { DAY_MS } from "#lib/ui/date.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatDate } from "#lib/ui/format.js";
  import { getLocale } from "#lib/paraglide/runtime.js";

  let {
    week,
  }: {
    /** Whether each UTC day of the current week, Monday first, was active. */
    week: boolean[];
  } = $props();

  // 1 January 2024 was a Monday. The days are UTC ones, like the streak's.
  const monday = Date.UTC(2024, 0, 1, 12);
  const day = (index: number, weekday: "narrow" | "long") =>
    formatDate(new Date(monday + index * DAY_MS), {
      weekday,
      timeZone: "UTC",
    });
  const today = (new Date().getUTCDay() + 6) % 7;

  const summary = $derived.by(() => {
    const active = week.flatMap((on, i) => (on ? [day(i, "long")] : []));
    return active.length > 0
      ? m.gamification_week_active({
          days: new Intl.ListFormat(getLocale()).format(active),
        })
      : m.gamification_week_none();
  });
</script>

<div role="img" aria-label={summary} class="flex justify-between gap-1">
  {#each week as active, i (i)}
    <span class="flex min-w-0 flex-1 flex-col items-center gap-1">
      <span
        style:--i={i}
        class="grid aspect-square w-full max-w-6.5 place-items-center rounded-full {active
          ? 'streak-day bg-btn text-btn-fg'
          : i === today
            ? 'shadow-[inset_0_0_0_2px_var(--btn)]'
            : 'bg-surface-2 in-[.go-row:hover]:bg-(--surface-2-hover)'}">
        {#if active}<Icon name="flame" class="h-3/5 w-3/5" />{/if}
      </span>
      <span
        class="text-xs leading-4 uppercase {i === today
          ? 'text-fg font-semibold'
          : 'text-dim'}">
        {day(i, "narrow")}
      </span>
    </span>
  {/each}
</div>
