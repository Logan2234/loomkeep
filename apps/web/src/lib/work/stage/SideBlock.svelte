<script lang="ts">
  import type { Snippet } from "svelte";

  // One subject of a work's page: a title, what goes beside it, its content.
  let {
    title,
    note,
    action,
    children,
    class: cls = "",
  }: {
    title: string;
    /** Quiet, right after the title: "3 this week". */
    note?: string | null;
    /** At the end of the title's line. */
    action?: Snippet;
    children: Snippet;
    class?: string;
  } = $props();
</script>

<section class={cls}>
  <div class="mb-2.5 flex items-baseline gap-3">
    <h2 class="font-display min-w-0 text-xl leading-tight font-bold">
      {title}
      {#if note}
        <span class="text-dim ml-1.5 font-sans text-sm font-normal">
          {note}
        </span>
      {/if}
    </h2>
    {#if action}<span class="ml-auto shrink-0">{@render action()}</span>{/if}
  </div>
  {@render children()}
</section>
