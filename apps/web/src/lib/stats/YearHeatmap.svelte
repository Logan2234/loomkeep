<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatDate, formatMonth, formatNumber } from "#lib/ui/format.js";

  // A year of days, as wide as the page: a column per week from Monday, half
  // the year on a phone where the days would be too small to tell apart.
  let { days }: { days: { date: string; count: number }[] } = $props();

  type Day = { date: string; count: number };

  const PHONE_WEEKS = 26;
  const DAY: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  };

  const weeks = $derived.by(() => {
    if (days.length === 0) return [];
    const firstWeekday = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
    const padded: (Day | null)[] = [
      ...Array<null>((firstWeekday + 6) % 7).fill(null),
      ...days,
    ];
    const columns: (Day | null)[][] = [];
    for (let i = 0; i < padded.length; i += 7) {
      columns.push(padded.slice(i, i + 7));
    }
    return layout.compact ? columns.slice(-PHONE_WEEKS) : columns;
  });

  const max = $derived(Math.max(1, ...days.map((day) => day.count)));
  const SHADES = [42, 60, 80, 100];
  const shade = (percent: number) =>
    `color-mix(in srgb, var(--btn) ${percent}%, var(--surface-2))`;
  const color = (count: number) =>
    count === 0
      ? "var(--surface-2)"
      : shade(SHADES[Math.ceil((count / max) * SHADES.length) - 1]);

  // A month is named under the first week it shows in, unless the next one
  // starts too soon after it for both names to fit.
  const MIN_WEEKS = 3;
  const months = $derived.by(() => {
    const starts = weeks.flatMap((week, at) => {
      const month = week.find((day) => day !== null)?.date.slice(0, 7);
      const before = weeks[at - 1]
        ?.find((day) => day !== null)
        ?.date.slice(0, 7);
      return month && month !== before ? [{ at, month }] : [];
    });
    return new Map(
      starts
        .filter(
          ({ at }, i) =>
            i === starts.length - 1 || starts[i + 1].at - at >= MIN_WEEKS,
        )
        .map(({ at, month }) => [at, formatMonth(month)]),
    );
  });

  const record = $derived(
    days.reduce<Day | null>(
      (best, day) => (day.count > (best?.count ?? 0) ? day : best),
      null,
    ),
  );
  let hovered = $state<Day | null>(null);

  const line = $derived(
    hovered
      ? m.stats_day_watched({
          date: formatDate(hovered.date, { ...DAY, timeZone: "UTC" }),
          count: formatNumber(hovered.count),
        })
      : record
        ? m.stats_video_record_day({
            count: formatNumber(record.count),
            date: formatDate(record.date, { ...DAY, timeZone: "UTC" }),
          })
        : "",
  );
</script>

<div
  class="flex gap-0.75"
  role="img"
  aria-label={m.stats_activity_heatmap()}
  onpointerleave={() => (hovered = null)}>
  {#each weeks as week, i (i)}
    <div class="flex min-w-0 flex-1 flex-col gap-0.75">
      {#each { length: 7 } as _, row (row)}
        {@const day = week[row]}
        <span
          data-date={day?.date}
          class="year-day aspect-square rounded-[3px]"
          style:--w={i}
          style:background={day ? color(day.count) : undefined}
          onpointerenter={() => (hovered = day ?? null)}></span>
      {/each}
      <span class="text-dim h-4 w-0 text-xs whitespace-nowrap">
        {months.get(i) ?? ""}
      </span>
    </div>
  {/each}
</div>
<div class="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
  <p class="text-soft min-h-6">{line}</p>
  <p class="text-dim flex items-center gap-1.25 text-sm" aria-hidden="true">
    {m.common_less()}
    {#each [0, ...SHADES] as percent (percent)}
      <span
        class="h-3 w-3 rounded-[3px]"
        style:background={percent ? shade(percent) : "var(--surface-2)"}></span>
    {/each}
    {m.common_more()}
  </p>
</div>
