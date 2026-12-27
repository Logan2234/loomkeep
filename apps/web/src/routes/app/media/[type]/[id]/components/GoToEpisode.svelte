<script lang="ts">
  import type { MediaDetailEpisodeDto } from "#lib/api/generated/contracts.js";
  import Modal from "#lib/ui/Modal.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { untrack } from "svelte";
  import { isAired, type EpisodeTab } from "./episodes";

  let {
    tabs,
    now,
    title,
    onGo,
    onClose,
  }: {
    /** The slices of the cut season. */
    tabs: EpisodeTab[];
    now: Date;
    title: (tab: EpisodeTab) => string;
    onGo: (episodeNumber: number) => void;
    onClose: () => void;
  } = $props();

  let value = $state<number | null>(null);
  let input = $state<HTMLInputElement>();

  const max = $derived(
    Math.max(...tabs.flatMap((t) => t.episodes.map((e) => e.number))),
  );
  const found = $derived.by(() => {
    if (value === null) return null;
    for (const tab of tabs) {
      const episode = tab.episodes.find((e) => e.number === value);
      if (episode) return { tab, episode };
    }
    return null;
  });

  const stateLabel = (episode: MediaDetailEpisodeDto) =>
    episode.seen
      ? m.media_goto_state_watched()
      : isAired(episode, now)
        ? m.media_goto_state_unwatched()
        : m.media_goto_state_upcoming();

  const v2 = isUiV2();
  const episodes = $derived(tabs.flatMap((t) => t.episodes));

  /** The first one still to watch, among those out. */
  const here = $derived(episodes.find((e) => !e.seen && isAired(e, now)));
  const latest = $derived(episodes.findLast((e) => isAired(e, now)));
  const shortcuts = $derived(
    [
      { label: m.media_goto_here(), episode: here },
      { label: m.media_goto_latest(), episode: latest },
      { label: m.media_goto_first(), episode: episodes.at(0) },
    ]
      .flatMap(({ label, episode }) =>
        episode ? [{ label, number: episode.number }] : [],
      )
      .filter((s, i, all) => all.findIndex((o) => o.number === s.number) === i),
  );
  // It opens on the episode to watch: one press away.
  if (isUiV2())
    value = untrack(() => (here ?? latest ?? episodes.at(0))?.number ?? null);

  const step = (by: number) =>
    (value = Math.min(max, Math.max(1, (value ?? 0) + by)));

  function submit(e: Event) {
    e.preventDefault();
    if (found) onGo(found.episode.number);
  }
</script>

{#snippet stepper(by: 1 | -1, label: string)}
  <button
    type="button"
    class="bg-surface-2 grid h-12 w-12 shrink-0 place-items-center rounded-full transition-[background-color,scale] hover:bg-(--surface-2-hover) active:scale-95 disabled:pointer-events-none disabled:opacity-40"
    aria-label={label}
    disabled={by < 0 ? (value ?? 1) <= 1 : (value ?? 0) >= max}
    onclick={() => step(by)}>
    <Icon name={by < 0 ? "minus" : "plus"} class="h-6 w-6" />
  </button>
{/snippet}

{#if v2}
  <Modal title={m.media_goto_title()} onclose={onClose} initialFocus={input}>
    <form id="goto-episode" class="flex flex-col gap-4" onsubmit={submit}>
      <div class="flex items-center justify-center gap-4">
        {@render stepper(-1, m.media_goto_fewer())}
        <input
          bind:this={input}
          bind:value
          type="number"
          inputmode="numeric"
          min="1"
          {max}
          aria-label={m.media_goto_number()}
          class="number-big" />
        {@render stepper(1, m.media_goto_more())}
      </div>
      <div
        class="bg-bg flex min-h-17 items-center gap-3 rounded-[14px] px-4 py-3"
        aria-live="polite">
        {#if found}
          {@const { episode, tab } = found}
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">
              {episode.title ??
                m.media_goto_found({ number: formatNumber(episode.number) })}
            </span>
            <span class="text-dim block text-sm">{title(tab)}</span>
          </span>
          <span
            class="flex shrink-0 items-center gap-1.5 text-sm font-semibold first-letter:uppercase {episode.seen
              ? 'text-success'
              : episode === here
                ? 'text-accent'
                : 'text-dim'}">
            {#if episode.seen}<Icon name="check" class="h-4 w-4" />{/if}
            {episode === here ? m.media_goto_here() : stateLabel(episode)}
          </span>
        {:else}
          <span class="text-dim text-sm">
            {value === null
              ? m.media_goto_range({ max: formatNumber(max) })
              : m.media_goto_not_found()}
          </span>
        {/if}
      </div>
      <div class="flex flex-wrap gap-2">
        {#each shortcuts as shortcut (shortcut.label)}
          <button
            type="button"
            class="answer"
            aria-pressed={value === shortcut.number}
            onclick={() => (value = shortcut.number)}>
            {shortcut.label}
          </button>
        {/each}
      </div>
    </form>
    {#snippet actions()}
      <div class="flex justify-end">
        <button
          type="submit"
          form="goto-episode"
          class="btn btn-primary"
          disabled={!found}>
          {m.media_goto_go()}
        </button>
      </div>
    {/snippet}
  </Modal>
{:else}
  <Modal title={m.media_goto_title()} onclose={onClose} initialFocus={input}>
    <form class="flex flex-col gap-3" onsubmit={submit}>
      <label class="flex flex-col gap-1 text-sm">
        {m.media_goto_label({ max: formatNumber(max) })}
        <input
          bind:this={input}
          bind:value
          type="number"
          inputmode="numeric"
          min="1"
          {max}
          class="input" />
      </label>
      <p class="timecode text-dim min-h-4 text-xs" aria-live="polite">
        {#if found}
          {m.media_goto_status({
            number: found.episode.number,
            state: stateLabel(found.episode),
            tab: title(found.tab),
          })}
        {:else if value !== null}
          {m.media_goto_not_found()}
        {/if}
      </p>
      <button type="submit" class="btn btn-primary" disabled={!found}>
        {m.media_goto_submit()}
      </button>
    </form>
  </Modal>
{/if}
