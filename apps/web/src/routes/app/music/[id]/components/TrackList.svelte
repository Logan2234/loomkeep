<script lang="ts">
  import type {
    MusicDetailDto,
    MusicTrackCreditsDto,
  } from "#lib/api/generated/contracts.js";
  import TrackCredits from "#lib/music/TrackCredits.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { SvelteSet } from "svelte/reactivity";
  import { scale, slide } from "svelte/transition";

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

<ol
  class="card divide-border v2:divide-y-0 v2:border-0 v2:bg-transparent v2:-mx-3 divide-y">
  {#each tracks as track (track.position)}
    {@const credits = track.recordingId
      ? creditsByRecording.get(track.recordingId)
      : undefined}
    {@const creditsOpen =
      !!track.recordingId && openCredits.has(track.recordingId)}
    <li class="v2:text-base text-sm">
      <div
        class="v2:px-3 v2:py-1 v2:min-h-11 v2:rounded-[10px] v2:hover:bg-surface-2 v2:transition-colors flex items-center gap-3 px-4 py-2.5">
        <span class="timecode text-dim w-6 shrink-0 text-right">
          {track.position}
        </span>
        <span class="v2:font-semibold min-w-0 flex-1 truncate">
          {track.title}
        </span>
        {#if track.durationMs !== null}
          <span class="timecode v2:text-sm shrink-0 text-xs">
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
            {#key starred}
              <span
                class="grid place-items-center"
                in:scale={{
                  duration: reduced ? 0 : 200,
                  start: 0.5,
                }}>
                <Icon
                  name="star"
                  class="h-4 w-4 {starred ? 'fill-accent' : ''}" />
              </span>
            {/key}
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
          <!-- Keeps the lengths of a V2 list in one column. -->
          <span class="v2:block hidden h-7 w-7 shrink-0"></span>
        {/if}
      </div>
      {#if credits && creditsOpen}
        <div
          class="v2:pt-3 v2:pl-12 pr-4 pb-4 pl-4 sm:pl-13"
          transition:slide={{ duration: reduced ? 0 : 200 }}>
          <TrackCredits {credits} />
        </div>
      {/if}
    </li>
  {/each}
</ol>
