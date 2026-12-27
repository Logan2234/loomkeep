<script lang="ts">
  import CountUp from "#lib/ui/CountUp.svelte";

  // Built from the same payload as the content below to prevent mismatched totals.
  let {
    tiles,
  }: {
    tiles: { value: string; unit?: string; label: string; alert?: boolean }[];
  } = $props();
</script>

<div
  class="my-5 mt-0 mb-9 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
  {#each tiles as tile (tile.label)}
    <div
      class="inset-card figure-tile min-w-0 px-4 py-3.5"
      class:border-danger={tile.alert}
      class:border-opacity-45={tile.alert}>
      <div
        class="font-display text-2xl text-[1.75rem] leading-none font-extrabold tracking-tight break-words tabular-nums"
        class:text-danger={tile.alert}>
        <CountUp text={tile.value} />{#if tile.unit}<small
            class="text-dim text-xs font-bold">
            {tile.unit}
          </small>{/if}
      </div>
      <div
        class="text-soft mt-1.5 font-sans text-[0.9375rem] leading-snug tracking-normal normal-case">
        {tile.label}
      </div>
    </div>
  {/each}
</div>
