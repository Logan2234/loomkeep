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

<div class="figure-tile flex flex-col gap-0.5 p-3.5">
  <span
    class="font-display text-xl text-[1.375rem] leading-tight font-extrabold tabular-nums"
    class:text-danger={alert}>
    <CountUp text={typeof value === "number" ? formatNumber(value) : value} />
  </span>
  <span class="text-soft text-sm">
    {label}
  </span>
</div>
