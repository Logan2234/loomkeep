<script lang="ts">
  import type { NavStyle } from "#lib/shell/nav-style.svelte.js";

  // Each menu in miniature: under the pointer of its `group`, it does what the
  // real one does.
  let { style }: { style: NavStyle } = $props();
</script>

<span
  class="bg-bg relative mb-3 block h-17 overflow-hidden rounded-[10px]"
  aria-hidden="true">
  {#if style === "marquee"}
    <span
      class="bg-btn/35 absolute top-2.5 left-2 h-3 w-9 rounded-[5px] transition-[translate] duration-400 ease-out group-hover:translate-y-7.5 motion-reduce:transition-none"
    ></span>
    <span class="absolute top-3.5 left-3 flex flex-col gap-2.75">
      {#each [26, 22, 26] as width, i (i)}
        <span
          class="bg-dim/60 block h-1 rounded-full"
          style:width={`${width}px`}></span>
      {/each}
    </span>
  {:else if style === "dock"}
    <span
      class="bg-surface-2 absolute bottom-0 left-1/2 flex -translate-x-1/2 translate-y-1/3 gap-1.5 rounded-t-lg px-2 pt-1.5 pb-2 transition-[translate] duration-300 ease-(--ease-pop) group-hover:-translate-y-2.5 motion-reduce:transition-none">
      {#each [0, 1, 2, 3] as i (i)}
        <span
          class="block h-2.75 w-2.75 rounded-[4px] {i === 1
            ? 'bg-btn'
            : 'bg-dim/60'}"></span>
      {/each}
    </span>
  {:else}
    <span
      class="bg-surface-2 absolute inset-y-0 left-0 flex w-5 flex-col gap-1.75 overflow-hidden px-1.5 pt-2.5 transition-[width] duration-300 ease-out group-hover:w-15 motion-reduce:transition-none">
      {#each [0, 1, 2, 3] as i (i)}
        <span class="flex items-center gap-1.5">
          <span
            class="h-2 w-2 shrink-0 rounded-[3px] {i === 1
              ? 'bg-btn'
              : 'bg-dim/60'}"></span>
          <span class="bg-dim/60 h-1 w-7 shrink-0 rounded-full"></span>
        </span>
      {/each}
    </span>
  {/if}
</span>
