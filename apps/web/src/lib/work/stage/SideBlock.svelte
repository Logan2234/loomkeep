<script lang="ts">
  import type { Snippet } from "svelte";

  // One subject of a work's page: a title, what goes beside it, its content.
  let {
    title,
    note,
    action,
    wideAction = false,
    children,
    class: cls = "",
  }: {
    title: string;
    /** Quiet, right after the title: "3 this week". */
    note?: string | null;
    /** At the end of the title's line. */
    action?: Snippet;
    /** On a small phone, `action` drops under the title rather than cover it. */
    wideAction?: boolean;
    children: Snippet;
    class?: string;
  } = $props();
</script>

<section class={cls}>
  <div
    class="mb-2.5 flex items-baseline justify-between gap-x-3 gap-y-2 {wideAction
      ? 'max-[379px]:flex-wrap'
      : ''}">
    <h2
      class="font-display flex min-w-0 flex-wrap items-baseline gap-x-2.5 text-xl leading-tight font-bold">
      {title}
      {#if note}
        <span class="text-dim font-sans text-sm font-normal">
          {note}
        </span>
      {/if}
    </h2>
    {#if action}<span class="shrink-0">{@render action()}</span>{/if}
  </div>
  {@render children()}
</section>
