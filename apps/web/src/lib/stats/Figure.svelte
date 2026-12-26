<script lang="ts">
  import CountUp from "#lib/ui/CountUp.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import type { Snippet } from "svelte";

  // A number read first, straight on the page, and what it counts under it.
  let {
    value,
    unit,
    label,
    hint,
    large = false,
    action,
  }: {
    value: string | number;
    /** Beside the number, in its size: "h", "p.". */
    unit?: string;
    label: string;
    hint?: string | null;
    /** The figures that open a page. */
    large?: boolean;
    action?: Snippet;
  } = $props();
</script>

<div class="figure-tile flex flex-col items-start">
  <p
    class="font-display leading-none font-extrabold tracking-tight tabular-nums {large
      ? 'text-[2.5rem] md:text-[2.75rem]'
      : 'text-[1.75rem]'}">
    <CountUp
      text={`${typeof value === "number" ? formatNumber(value) : value}${unit ? ` ${unit.trim()}` : ""}`} />
  </p>
  <p class="text-soft mt-1.5 leading-snug">{label}</p>
  {#if hint}<p class="text-dim text-sm">{hint}</p>{/if}
  {@render action?.()}
</div>
