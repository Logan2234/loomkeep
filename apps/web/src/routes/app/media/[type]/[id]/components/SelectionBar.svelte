<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { EpisodeWatchBatchAction } from "@loomkeep/shared/contracts";

  let {
    count,
    actions,
    busy,
    onAction,
    onExit,
  }: {
    count: number;
    actions: { watch: string[]; rewatch: string[]; unwatch: string[] };
    busy: boolean;
    onAction: (action: EpisodeWatchBatchAction, ids: string[]) => void;
    onExit: () => void;
  } = $props();

  // The library's selection bar, with what an episode can be marked.
  const ACTION =
    "inline-flex h-10.5 min-w-0 items-center justify-center gap-2 rounded-xl px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-[background-color,transform] active:scale-95 disabled:pointer-events-none disabled:opacity-40 max-sm:flex-1 max-sm:px-2";
  const QUIET = "hover:bg-(--surface-2-hover)";
</script>

{#snippet exit()}
  <button
    type="button"
    class="text-dim hover:text-fg grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-[background-color,color,transform] hover:bg-(--surface-2-hover) active:scale-95"
    aria-label={m.media_selection_exit()}
    onclick={onExit}>
    <Icon name="x" class="h-4.5 w-4.5" />
  </button>
{/snippet}

<div
  role="toolbar"
  aria-label={m.media_selection_toolbar()}
  class="bg-surface-2 mx-auto w-full rounded-[18px] p-1.5 shadow-2xl shadow-black/45 sm:flex sm:w-max sm:max-w-full sm:items-center sm:gap-1">
  <div class="flex items-center max-sm:pb-1 max-sm:pl-2.5">
    <p
      class="pr-3 font-semibold whitespace-nowrap tabular-nums max-sm:flex-1 sm:pl-3"
      aria-live="polite">
      {count === 1
        ? m.media_selection_episodes_one()
        : m.media_selection_episodes({ count })}
    </p>
    <span class="sm:hidden">{@render exit()}</span>
  </div>
  {#if count > 0}
    <div class="flex min-w-0 items-center gap-1">
      {#if actions.watch.length > 0}
        <button
          type="button"
          class="bg-(--btn) text-(--btn-fg) hover:bg-(--btn-hover) {ACTION}"
          disabled={busy}
          onclick={() => onAction("watch", actions.watch)}>
          <Icon name="check" class="h-4.5 w-4.5 shrink-0" />
          {m.media_bulk_watch_short()}
        </button>
      {/if}
      {#if actions.rewatch.length > 0}
        <button
          type="button"
          class="{QUIET} {ACTION}"
          disabled={busy}
          onclick={() => onAction("rewatch", actions.rewatch)}>
          <Icon name="refresh" class="h-4.5 w-4.5 shrink-0" />
          {m.media_bulk_rewatch_short()}
        </button>
        <button
          type="button"
          class="{QUIET} {ACTION}"
          disabled={busy}
          onclick={() => onAction("unwatch", actions.unwatch)}>
          {m.media_bulk_unwatch_short()}
        </button>
      {/if}
    </div>
  {/if}
  <span class="max-sm:hidden">{@render exit()}</span>
</div>
