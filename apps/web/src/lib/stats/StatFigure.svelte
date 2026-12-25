<script lang="ts">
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

<div class="flex flex-col gap-0.5">
  <span
    class="font-display text-xl font-extrabold tabular-nums"
    class:text-danger={alert}>
    {typeof value === "number" ? formatNumber(value) : value}
  </span>
  <span class="text-dim v2:text-sm text-[0.71875rem]">{label}</span>
</div>
