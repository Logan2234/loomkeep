<script lang="ts">
  import type { PodcastTemporalDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Columns from "#lib/stats/Columns.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { STATS_WINDOWS, type StatsWindow } from "@loomkeep/shared/contracts";

  // The days and the hours one watches or listens, over the period picked.
  let {
    title,
    times,
    period = $bindable(),
  }: {
    title: string;
    times: PodcastTemporalDto;
    period: StatsWindow;
  } = $props();

  const PERIODS: Record<StatsWindow, () => string> = {
    ALL: m.search_tab_all,
    YEAR: m.common_year,
    MONTH: m.common_month,
    WEEK: m.common_week,
  };

  // Monday first; the API's days start on Sunday.
  const weekdays = $derived(
    [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
      label: formatDate(new Date(Date.UTC(2026, 7, 30 + weekday)), {
        weekday: "short",
        timeZone: "UTC",
      }),
      value: times.byWeekday.find((w) => w.weekday === weekday)?.count ?? 0,
    })),
  );
  const hours = $derived(
    times.byHour.map((h) => ({
      label: m.stats_clock_hour({ hour: h.hour }),
      value: h.count,
    })),
  );
</script>

<section>
  <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
    <h2 class="text-xl font-bold">{title}</h2>
    <SegmentedControl
      class="md:ml-auto"
      label={title}
      options={STATS_WINDOWS.map((value) => ({
        value,
        label: PERIODS[value](),
      }))}
      value={period}
      onChange={(next) => (period = next)} />
  </div>
  <div class="grid gap-x-10 gap-y-6 md:grid-cols-[2fr_5fr]">
    <Columns points={weekdays} label={m.stats_weekday()} height={110} />
    <Columns
      points={hours}
      label={m.stats_hour()}
      labelEvery={3}
      height={110} />
  </div>
</section>
