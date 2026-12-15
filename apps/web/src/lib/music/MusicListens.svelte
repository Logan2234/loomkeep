<script lang="ts">
  // An album's listens: the first one dated by the entry, the later ones
  // (relistens) one row each, as a film's rewatches are.
  import Icon from "#lib/ui/Icon.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { MusicStatus } from "@loomkeep/shared/enums";
  import { slide } from "svelte/transition";

  let {
    entry,
    saving,
    onListened,
    onListening,
    onRelisten,
    onRemoveRelisten,
    onRemoveFirstListen,
  }: {
    entry: {
      status: MusicStatus;
      finishedAt: string | null;
      relistens: { id: string; finishedAt: string }[];
    };
    saving: boolean;
    onListened: () => void;
    onListening: () => void;
    onRelisten: () => void;
    onRemoveRelisten: (relistenId: string) => void;
    /** The oldest relisten takes its place, or the album goes back to listen. */
    onRemoveFirstListen: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const listened = $derived(entry.status === "LISTENED");
  // Oldest first, so the numbering reads as the listens came.
  const relistens = $derived([...entry.relistens].reverse());
</script>

<div class="flex flex-wrap gap-2">
  {#if listened}
    <button
      type="button"
      class="btn btn-primary"
      disabled={saving}
      onclick={onRelisten}>
      {m.music_add_relisten()}
    </button>
  {:else}
    <button
      type="button"
      class="btn btn-primary"
      disabled={saving}
      onclick={onListened}>
      <Icon name="check" class="h-4 w-4" />
      {m.music_mark_listened()}
    </button>
    {#if entry.status !== "LISTENING"}
      <button
        type="button"
        class="btn btn-ghost border-border border"
        disabled={saving}
        onclick={onListening}>
        <Icon name="play" class="h-4 w-4" />
        {m.music_start_listening()}
      </button>
    {/if}
  {/if}
</div>

{#if entry.finishedAt}
  <div class="mt-4">
    <p class="timecode text-micro mb-2 tracking-[0.18em] uppercase">
      {m.music_listens()} · {relistens.length + 1}
    </p>
    <ol class="flex flex-col gap-1.5">
      <li
        class="bg-surface border-border flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
        <span class="timecode text-accent w-6 text-xs">01</span>
        <span class="flex-1">{m.music_first_listen()}</span>
        <span class="timecode text-dim text-xs">
          {formatDate(entry.finishedAt)}
        </span>
        <button
          type="button"
          class="btn-icon text-dim hover:text-danger transition-colors"
          aria-label={m.music_delete_first_listen()}
          disabled={saving}
          onclick={onRemoveFirstListen}>
          <Icon name="x" class="h-3.5 w-3.5" />
        </button>
      </li>
      {#each relistens as relisten, i (relisten.id)}
        <li
          transition:slide={{ duration: reduced ? 0 : 200 }}
          class="bg-surface border-border flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
          <span class="timecode text-accent w-6 text-xs">
            {String(i + 2).padStart(2, "0")}
          </span>
          <span class="flex-1">{m.music_relisten()}</span>
          <span class="timecode text-dim text-xs">
            {formatDate(relisten.finishedAt)}
          </span>
          <button
            type="button"
            class="btn-icon text-dim hover:text-danger transition-colors"
            aria-label={m.music_delete_relisten()}
            disabled={saving}
            onclick={() => onRemoveRelisten(relisten.id)}>
            <Icon name="x" class="h-3.5 w-3.5" />
          </button>
        </li>
      {/each}
    </ol>
  </div>
{:else}
  <p class="text-dim mt-2.5 text-sm">{m.music_listens_hint()}</p>
{/if}
