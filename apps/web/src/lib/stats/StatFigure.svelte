<script lang="ts">
  import CountUp from "#lib/ui/CountUp.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  let {
    value,
    label,
    alert = false,
  }: {
    value: string | number;
    label: string;
    /** Turns the figure red — used for a moderation queue that isn't empty. */
    alert?: boolean;
  } = $props();
</script>

<div class="figure-tile v2:p-3.5 flex flex-col gap-0.5">
  <span
    class="font-display v2:text-[1.375rem] v2:leading-tight text-xl font-extrabold tabular-nums"
    class:text-danger={alert}>
    <CountUp text={typeof value === "number" ? formatNumber(value) : value} />
  </span>
  <span class="text-dim v2:text-soft v2:text-sm text-[0.71875rem]">
    {label}
  </span>
</div>
