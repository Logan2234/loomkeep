<script lang="ts">
  import FavoriteStar from "#lib/ui/FavoriteStar.svelte";
  import type {
    MusicDetailDto,
    MusicTrackCreditsDto,
  } from "#lib/api/generated/contracts.js";
  import TrackCredits from "#lib/music/TrackCredits.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { SvelteSet } from "svelte/reactivity";
  import { slide } from "svelte/transition";

  let {
    tracks,
    creditsByRecording,
    isStarred,
    onToggleStar,
  }: {
    tracks: MusicDetailDto["tracks"];
    creditsByRecording: Map<
      string,
      MusicTrackCreditsDto["tracks"][number]["credits"]
    >;
    /** Left out for an album not tracked: there is nothing to star. */
    isStarred?: (recordingId: string) => boolean;
    onToggleStar: (recordingId: string, title: string) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  // By recording: several tracks can stay open to compare them.
  const openCredits = new SvelteSet<string>();

  function formatTrackDuration(ms: number): string {
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }
</script>

<ol class="card divide-border -mx-3 divide-y-0 border-0 bg-transparent">
  {#each tracks as track (track.position)}
    {@const credits = track.recordingId
      ? creditsByRecording.get(track.recordingId)
      : undefined}
    {@const creditsOpen =
      !!track.recordingId && openCredits.has(track.recordingId)}
    <li class="text-base">
      <div
        class="hover:bg-surface-2 flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-1 transition-colors">
        <span class="timecode text-dim w-6 shrink-0 text-right">
          {track.position}
        </span>
        <span class="min-w-0 flex-1 truncate font-semibold">
          {track.title}
        </span>
        {#if track.durationMs !== null}
          <span class="timecode shrink-0 text-sm">
            {formatTrackDuration(track.durationMs)}
          </span>
        {/if}
        {#if isStarred && track.recordingId}
          {@const recordingId = track.recordingId}
          {@const starred = isStarred(recordingId)}
          <button
            type="button"
            class="btn-icon -my-1 shrink-0 transition-colors {starred
              ? 'text-accent'
              : 'text-dim hover:text-fg'}"
            aria-pressed={starred}
            aria-label={m.music_star_track({ title: track.title })}
            onclick={() => onToggleStar(recordingId, track.title)}>
            <FavoriteStar on={starred} class="h-4 w-4" fill="fill-accent" />
          </button>
        {/if}
        {#if credits && track.recordingId}
          {@const recordingId = track.recordingId}
          <button
            type="button"
            class="btn-icon -my-1 shrink-0 transition-colors {creditsOpen
              ? 'text-accent'
              : 'text-dim hover:text-fg'}"
            aria-expanded={creditsOpen}
            aria-label={m.music_track_credits({ title: track.title })}
            onclick={() =>
              openCredits.has(recordingId)
                ? openCredits.delete(recordingId)
                : openCredits.add(recordingId)}>
            <Icon
              name="chevron-down"
              class="h-4 w-4 transition-transform {creditsOpen
                ? 'rotate-180'
                : ''}" />
          </button>
        {:else if creditsByRecording.size > 0}
          <!-- Keeps the lengths of a list in one column. -->
          <span class="block h-7 w-7 shrink-0"></span>
        {/if}
      </div>
      {#if credits && creditsOpen}
        <div
          class="pt-3 pr-4 pb-4 pl-12"
          transition:slide={{ duration: reduced ? 0 : 200 }}>
          <TrackCredits {credits} />
        </div>
      {/if}
    </li>
  {/each}
</ol>
