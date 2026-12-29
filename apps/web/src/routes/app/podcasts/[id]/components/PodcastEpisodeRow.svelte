<script lang="ts">
  import type { PodcastEpisodeDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import FavoriteStar from "#lib/ui/FavoriteStar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { episodeFacts, listenedLabel } from "./episode-label";

  let {
    episode,
    tracked,
    language,
    busy,
    selecting,
    checked,
    starred,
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
    onToggleStar: () => void;
    onListen: () => void;
    onRelisten: () => void;
    onUnlisten: () => void;
    onListenThrough: () => void;
    onToggle: () => void;
  } = $props();

  let open = $state(false);

  const heard = $derived(episode.listenCount > 0);
  const listened = $derived(listenedLabel(episode));
</script>

<li class="border-border border-b py-3 last:border-b-0">
  <div class="flex items-start gap-3">
    {#if selecting}
      <input
        type="checkbox"
        class="mt-1 h-5 w-5 shrink-0 accent-(--accent)"
        aria-label={m.podcast_episode_select({ title: episode.title })}
        {checked}
        onchange={onToggle} />
    {/if}
    <div class="min-w-0 flex-1">
      <button
        type="button"
        class="hover:text-accent text-left leading-snug font-semibold break-words transition-colors {heard
          ? 'text-dim'
          : ''}"
        lang={language ?? undefined}
        aria-expanded={open}
        onclick={() => (open = !open)}>
        {episode.title}
      </button>
      <p class="text-dim mt-0.5 text-sm">{episodeFacts(episode)}</p>
      {#if listened}<p class="text-dim text-sm">{listened}</p>{/if}
    </div>

    {#if tracked && !selecting}
      <button
        type="button"
        class="btn-icon mt-1 shrink-0 transition-colors {starred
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
              class="bg-btn text-btn-fg relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={m.podcast_episode_listened_named({
                title: episode.title,
              })}
              onclick={toggle}
              {onkeydown}>
              <Icon name="check" class="h-5 w-5" />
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
    <div class="mt-2 max-w-prose">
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
