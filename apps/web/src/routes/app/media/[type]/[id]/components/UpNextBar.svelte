<script lang="ts">
  import { episodeTitle } from "./episode-format";
  import type { MediaDetailEpisodeDto } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fly } from "svelte/transition";

  const reduced = prefersReducedMotion();

  let {
    episode,
    code,
    countdown,
    busy,
    onGo,
    onMark,
  }: {
    episode: MediaDetailEpisodeDto;
    code: string;
    /** Set when the episode is only announced: nothing to mark yet. */
    countdown: string | null;
    busy: boolean;
    onGo: () => void;
    onMark: () => void;
  } = $props();

  const label = $derived(
    countdown === null
      ? m.media_up_next({ code })
      : m.media_next_announced({ code }),
  );
</script>

<div
  class="border-border bg-surface flex items-center gap-2 rounded-2xl border p-2 shadow-xl">
  <button
    type="button"
    class="group flex min-w-0 flex-1 items-center gap-3 rounded-md text-left"
    aria-label={m.media_go_to_code({ code })}
    onclick={onGo}>
    <span
      class="bg-surface-2 text-dim/60 grid h-9 w-16 shrink-0 place-items-center overflow-hidden rounded-md">
      {#if episode.stillUrl}
        <img src={episode.stillUrl} alt="" class="h-full w-full object-cover" />
      {:else}
        <Icon name="tv" class="h-4 w-4" />
      {/if}
    </span>
    {#key code}
      <span
        class="block min-w-0"
        in:fly={{ y: reduced ? 0 : 6, duration: reduced ? 0 : 180 }}>
        <span
          class="timecode text-dim v2:text-xs v2:font-sans block truncate text-[0.7rem]">
          {label}
        </span>
        <span
          class="group-hover:text-accent block truncate text-sm font-semibold transition-colors duration-150">
          {episodeTitle(episode)}
        </span>
      </span>
    {/key}
  </button>
  {#if countdown !== null}
    <span
      class="timecode border-border text-dim shrink-0 rounded-lg border px-2.5 py-1 text-xs"
      title={m.media_not_aired()}>
      {countdown}
    </span>
  {:else}
    <button
      type="button"
      class="btn bg-accent/15 text-accent hover:bg-accent/25 v2:bg-btn v2:text-btn-fg v2:hover:bg-btn-hover v2:px-4 h-11 shrink-0 gap-1.5 px-3"
      disabled={busy}
      aria-label={m.media_mark_watched_code({ code })}
      onclick={onMark}>
      <Icon name="check" class="h-4 w-4" />
      {m.media_episode_watched()}
    </button>
  {/if}
</div>
