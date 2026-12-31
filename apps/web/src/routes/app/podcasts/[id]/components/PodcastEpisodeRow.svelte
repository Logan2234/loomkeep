<script lang="ts">
  import type { PodcastEpisodeDto } from "#lib/api/generated/contracts.js";
  import type { XpGained } from "#lib/gamification/xp-gain.svelte.js";
  import XpGain from "#lib/gamification/XpGain.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import FavoriteStar from "#lib/ui/FavoriteStar.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import { episodeFacts, listenedLabel } from "./episode-label";

  let {
    episode,
    tracked,
    language,
    busy,
    selecting,
    checked,
    starred,
    heard,
    just,
    gain,
    fresh,
    shown,
    onToggleStar,
    onListen,
    onRelisten,
    onUnlisten,
    onListenThrough,
    onToggle,
  }: {
    episode: PodcastEpisodeDto;
    /** In the member's library: its episodes can be marked. */
    tracked: boolean;
    language: string | null;
    busy: boolean;
    selecting: boolean;
    checked: boolean;
    starred: boolean;
    heard: boolean;
    /** Marked a moment ago: the tick pops. */
    just: boolean;
    /** The XP it just earned, floating off the tick. */
    gain: XpGained | null;
    /** Out in the last few days. */
    fresh: boolean;
    /** Asked for from the wave: lit for a moment, its details open. */
    shown: boolean;
    onToggleStar: () => void;
    onListen: () => void;
    onRelisten: () => void;
    onUnlisten: () => void;
    onListenThrough: () => void;
    onToggle: () => void;
  } = $props();

  let open = $state(false);

  $effect(() => {
    if (shown) open = true;
  });

  const reduced = prefersReducedMotion();
  const facts = $derived(episodeFacts(episode, false));
  const listened = $derived(listenedLabel(episode));
</script>

<li
  id="episode-{episode.id}"
  class="-mx-2 rounded-xl px-2 py-2.5 transition-colors duration-300 md:-mx-3 md:px-3 {shown
    ? 'bg-accent/15'
    : checked
      ? 'bg-accent/10'
      : 'hover:bg-surface'}">
  <div class="flex items-center gap-3">
    {#if selecting}
      <input
        type="checkbox"
        class="h-5 w-5 shrink-0 accent-(--accent)"
        aria-label={m.podcast_episode_select({ title: episode.title })}
        {checked}
        onchange={onToggle} />
    {/if}
    <time
      datetime={episode.publishedAt}
      class="w-10 shrink-0 text-center leading-none {heard ? 'text-dim' : ''}">
      <span class="font-display block text-xl font-extrabold">
        {formatDate(episode.publishedAt, { day: "numeric" })}
      </span>
      <span class="text-dim text-micro">
        {formatDate(episode.publishedAt, { weekday: "short" })}
      </span>
    </time>
    <div class="min-w-0 flex-1">
      <button
        type="button"
        class="hover:text-accent max-w-full text-left leading-snug font-semibold break-words transition-colors {heard
          ? 'text-dim'
          : ''}"
        lang={language ?? undefined}
        aria-expanded={open}
        onclick={() => (open = !open)}>
        {episode.title}
      </button>
      <p class="text-dim mt-0.5 text-sm">
        {#if fresh && !heard}
          <span class="text-accent font-bold">{m.common_new()}</span>
          {#if facts}·{/if}
        {/if}
        {facts}
      </p>
      {#if listened}<p class="text-dim text-sm">{listened}</p>{/if}
    </div>

    {#if tracked && !selecting}
      <button
        type="button"
        class="btn-icon shrink-0 transition-colors {starred
          ? 'text-accent'
          : 'text-dim hover:text-fg'}"
        aria-pressed={starred}
        aria-label={m.music_star_track({ title: episode.title })}
        onclick={onToggleStar}>
        <FavoriteStar on={starred} class="h-4 w-4" fill="fill-accent" />
      </button>
      {#if heard}
        <Dropdown placement="bottom-end">
          {#snippet trigger({ toggle, onkeydown, open: menuOpen })}
            <button
              type="button"
              class:tick-just={just}
              class="bg-btn text-btn-fg relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={m.podcast_episode_listened_named({
                title: episode.title,
              })}
              onclick={toggle}
              {onkeydown}>
              <Icon name="check" class="h-5 w-5" />
              <XpGain {gain} />
            </button>
          {/snippet}
          {#snippet children({ close })}
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              onclick={() => {
                close();
                onRelisten();
              }}>
              <Icon name="refresh" class="h-4 w-4" />
              {m.music_relisten()}
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              onclick={() => {
                close();
                onUnlisten();
              }}>
              <Icon name="x" class="h-4 w-4" />
              {m.podcast_episode_unlisten()}
            </button>
          {/snippet}
        </Dropdown>
      {:else}
        <button
          type="button"
          class="hover:border-btn relative h-10 w-10 shrink-0 rounded-full border-2 border-(--field) transition-[border-color,transform] duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none"
          disabled={busy}
          aria-label={m.podcast_episode_mark_named({ title: episode.title })}
          title={m.podcast_episode_mark()}
          onclick={onListen}></button>
      {/if}
    {/if}
  </div>

  {#if open}
    <div
      class="mt-2 max-w-prose pl-13"
      transition:slide={{ duration: reduced ? 0 : 200 }}>
      {#if episode.overview}
        <p
          class="text-soft text-sm break-words whitespace-pre-line"
          lang={language ?? undefined}>
          {episode.overview}
        </p>
      {/if}
      <div class="mt-3 flex flex-wrap gap-2 empty:hidden">
        {#if episode.url}
          <a
            href={episode.url}
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-ghost">
            {m.podcast_episode_open_site()} ↗
          </a>
        {/if}
        {#if tracked}
          <button
            type="button"
            class="btn btn-ghost"
            disabled={busy}
            onclick={onListenThrough}>
            <Icon name="check" class="h-4 w-4" />
            {m.podcast_episode_listen_through()}
          </button>
        {/if}
      </div>
    </div>
  {/if}
</li>
