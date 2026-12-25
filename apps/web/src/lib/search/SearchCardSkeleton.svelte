<script lang="ts">
  import PosterGrid from "#lib/work/PosterGrid.svelte";

  // V1: results still loading, as cards.
  let { count, square = false }: { count: number; square?: boolean } = $props();
</script>

<PosterGrid>
  {#each { length: count } as _, i (i)}
    <div class="card flex flex-col">
      <div class="skeleton w-full {square ? 'aspect-square' : 'aspect-2/3'}">
      </div>
      <div class="flex flex-col gap-2 p-3">
        <div class="skeleton h-3.5 w-4/5 rounded"></div>
        <div class="skeleton h-3 w-1/2 rounded"></div>
      </div>
    </div>
  {/each}
</PosterGrid>
