<script lang="ts">
  import type { PodcastEpisodeDto } from "#lib/api/generated/contracts.js";
  import XpGain from "#lib/gamification/XpGain.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import { fly } from "svelte/transition";
  import { formatDate, MONTH_YEAR_OPTIONS } from "#lib/ui/format.js";
  import { episodeFacts } from "./episode-label";
  import type { EpisodeListening } from "./episode-listening.svelte";

  // What to hear next, and the word that it is all heard once nothing waits.
  let {
    next,
    caughtUp,
    usualDay,
    silentSince,
    coverUrl,
    language,
    listening,
    quiet,
  }: {
    next: PodcastEpisodeDto | null;
    caughtUp: boolean;
    /** The day its episodes come out, when they keep to one. */
    usualDay: string | null;
    /** When its last episode came out (ISO), for a show gone quiet. */
    silentSince: string | null;
    coverUrl: string | null;
    language: string | null;
    listening: EpisodeListening;
    /** The page's yellow button is another one. */
    quiet: boolean;
  } = $props();

  const reduced = prefersReducedMotion();

  // The XP shows on the button that earned it, its episode already gone.
  let marked = $state<string | null>(null);
</script>

{#if next}
  <section
    class="bg-surface overflow-hidden rounded-2xl p-4"
    aria-label={m.media_episode_next()}>
    {#key next.id}
      <div in:fly={{ x: reduced ? 0 : 18, duration: reduced ? 0 : 240 }}>
        <div class="flex gap-3.5">
          {#if coverUrl}
            <Poster
              src={coverUrl}
              title=""
              alt=""
              caption={false}
              square
              containerClass="w-16 shrink-0"
              class="rounded-lg" />
          {/if}
          <div class="min-w-0">
            <p class="text-dim text-sm">{m.media_episode_next()}</p>
            <p
              class="font-display text-xl leading-tight font-bold break-words"
              lang={language ?? undefined}>
              {next.title}
            </p>
            <p class="text-dim mt-0.5 text-sm">{episodeFacts(next)}</p>
          </div>
        </div>
        {#if next.overview}
          <p
            class="text-soft mt-3 line-clamp-3 max-w-prose text-sm"
            lang={language ?? undefined}>
            {next.overview}
          </p>
        {/if}
      </div>
    {/key}
    <button
      type="button"
      class="btn relative mt-3.5 max-md:w-full {quiet
        ? 'btn-ghost'
        : 'btn-primary'}"
      disabled={listening.busy}
      aria-label={m.podcast_episode_mark_named({ title: next.title })}
      onclick={() => {
        marked = next.id;
        listening.act("listen", [next.id]);
      }}>
      <Icon name="check" class="h-5 w-5" />
      {m.podcast_episode_heard()}
      <XpGain gain={marked ? listening.gainOf(marked) : null} />
    </button>
  </section>
{:else if caughtUp}
  <section
    class="bg-surface flex items-center gap-3.5 rounded-2xl p-4"
    in:fly={{ y: reduced ? 0 : 8, duration: reduced ? 0 : 240 }}>
    <span
      class="bg-success text-bg grid h-11 w-11 shrink-0 place-items-center rounded-full">
      <Icon name="check" class="h-6 w-6" />
    </span>
    <div class="min-w-0">
      <p class="font-display text-xl leading-tight font-bold">
        {m.podcast_nothing_waiting()}
      </p>
      <p class="text-soft text-sm">
        {silentSince
          ? m.podcast_nothing_waiting_since({
              date: formatDate(silentSince, MONTH_YEAR_OPTIONS),
            })
          : usualDay
            ? m.podcast_nothing_waiting_day({ day: usualDay })
            : m.podcast_nothing_waiting_hint()}
      </p>
    </div>
  </section>
{/if}
