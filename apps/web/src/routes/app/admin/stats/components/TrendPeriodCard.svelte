<script
  lang="ts"
  generics="T extends { period: TrendPeriod; points: TrendPointDto[] }">
  import type { TrendPointDto } from "#lib/api/generated/contracts.js";
  import { type SelectOption } from "#lib/types/select-option.js";

  // A curve card owning its own bucket-size picker: /admin/stats has no global
  // period selector, so each temporal card re-queries its own endpoint. The
  // payload carries the default (weekly) curve; picking another period
  // overrides it locally, and remounting the section drops the override. The
  // curve on screen stays until the next one is there.
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import TrendChart from "#lib/ui/TrendChart.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { TrendPeriod } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";

  let {
    title,
    description = "",
    initial,
    load,
    footer,
  }: {
    title: string;
    /** Sentence prefixed to the cadence line; the cadence alone when empty. */
    description?: string;
    initial: T;
    load: (period: TrendPeriod) => Promise<T>;
    /** The figures under the curve — they read fields only the caller knows. */
    footer: Snippet<[T]>;
  } = $props();

  const PERIODS: SelectOption<TrendPeriod>[] = [
    { value: "day", label: m.common_day() },
    { value: "week", label: m.common_week() },
    { value: "month", label: m.common_month() },
    { value: "year", label: m.common_year() },
  ];
  const CADENCE: Record<TrendPeriod, string> = {
    day: m.admin_trend_cadence_day(),
    week: m.admin_trend_cadence_week(),
    month: m.admin_trend_cadence_month(),
    year: m.admin_trend_cadence_year(),
  };

  let picked = $state.raw<T | null>(null);
  const periodMut = createApiMutation(() => ({
    mutate: (period: TrendPeriod) => load(period),
    onSuccess: (next) => (picked = next),
  }));

  const trend = $derived(picked ?? initial);
  const selected = $derived(
    periodMut.loading ? periodMut.variables! : trend.period,
  );

  function setPeriod(period: TrendPeriod) {
    if (period === selected || periodMut.loading) return;
    periodMut.mutate(period);
  }
</script>

<div
  class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 p-4">
  <div class="mb-3.5 flex flex-wrap items-start justify-between gap-2">
    <div>
      <h3
        class="font-display v2:font-sans v2:text-lg v2:font-semibold text-[0.9375rem] font-bold">
        {title}
      </h3>
      <p class="text-dim v2:text-sm mt-0.5 text-xs">
        {description ? `${description} ` : ""}{CADENCE[trend.period]}
      </p>
    </div>
    <SegmentedControl
      label={title}
      options={PERIODS.map((period) => ({
        ...period,
        disabled: periodMut.loading,
      }))}
      value={selected}
      onChange={setPeriod} />
  </div>

  <div class="transition-opacity" class:opacity-50={periodMut.loading}>
    <TrendChart points={trend.points} period={trend.period} />
  </div>
  {@render footer(trend)}
  {#if periodMut.error}
    <p class="text-danger mt-1.5 text-xs">{periodMut.error}</p>
  {/if}
</div>
