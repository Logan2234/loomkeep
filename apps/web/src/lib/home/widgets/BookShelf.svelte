<script lang="ts">
  // A year's reading as a shelf: a spine per book of the goal, filled once
  // read. Past SHELF_MAX books the spines would be threads: the caller draws a
  // plain bar.
  let {
    completed,
    target,
    height,
  }: { completed: number; target: number; height: number } = $props();

  const HEIGHTS = [100, 86, 94, 80, 100, 90, 84, 97, 88, 100, 82, 93];
  const TONES = [100, 84, 106, 74, 92, 110];
</script>

<div
  class="border-surface-2 flex items-end gap-1 border-b-3 px-0.5"
  style:height={`${height}px`}
  aria-hidden="true">
  {#each { length: target } as _, i (i)}
    <i
      class="spine max-w-6.5 flex-1 rounded-t-[4px]"
      class:read={i < completed}
      style:height={`${HEIGHTS[i % HEIGHTS.length]}%`}
      style:--tone={`${TONES[i % TONES.length]}%`}></i>
  {/each}
</div>

<style>
  .spine {
    box-shadow: inset 0 0 0 1.5px var(--surface-2-hover);
    transition: background-color 300ms ease-out;
  }

  .read {
    background: linear-gradient(90deg, transparent 72%, rgb(0 0 0 / 0.2) 72%)
      var(--stat-books);
    box-shadow: none;
    filter: brightness(var(--tone));
  }
</style>
