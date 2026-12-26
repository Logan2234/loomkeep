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
  class="v2:mt-0 v2:mb-9 v2:gap-3 my-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
  {#each tiles as tile (tile.label)}
    <div
      class="inset-card figure-tile min-w-0 px-4 py-3.5"
      class:border-danger={tile.alert}
      class:border-opacity-45={tile.alert}>
      <div
        class="font-display v2:text-[1.75rem] text-2xl leading-none font-extrabold tracking-tight break-words tabular-nums"
        class:text-danger={tile.alert}>
        <CountUp text={tile.value} />{#if tile.unit}<small
            class="text-dim text-xs font-bold">
            {tile.unit}
          </small>{/if}
      </div>
      <div
        class="text-dim text-micro v2:text-soft v2:mt-1.5 v2:font-sans v2:text-[0.9375rem] v2:leading-snug v2:tracking-normal v2:normal-case mt-2 font-mono tracking-[0.08em] uppercase">
        {tile.label}
      </div>
    </div>
  {/each}
</div>
