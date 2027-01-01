<script lang="ts">
  import {
    BOOK_STATUS_DESC,
    BOOK_STATUS_META,
    GAME_STATUS_DESC,
    GAME_STATUS_META,
    MEDIA_STATUS_DESC,
    MEDIA_STATUS_META,
    MUSIC_STATUS_DESC,
    MUSIC_STATUS_META,
    PODCAST_STATUS_DESC,
    PODCAST_STATUS_META,
  } from "#lib/constants/status-labels.js";
  import {
    STATUS_LOOKS,
    type StatusTone,
  } from "#lib/constants/status-looks.js";
  import type {
    BookStatus,
    EntryStatus,
    GameStatus,
    MusicStatus,
    PodcastStatus,
  } from "@loomkeep/shared/enums";
  import Icon from "../ui/Icon.svelte";

  let {
    domain,
    status,
    class: cls = "",
  }: (
    | { domain: "MEDIA"; status: EntryStatus }
    | { domain: "BOOKS"; status: BookStatus }
    | { domain: "GAMES"; status: GameStatus }
    | { domain: "MUSIC"; status: MusicStatus }
    | { domain: "PODCASTS"; status: PodcastStatus }
  ) & {
    class?: string;
  } = $props();

  const TEXTS: Record<
    typeof domain,
    { meta: Record<string, { label: string }>; desc: Record<string, string> }
  > = {
    MEDIA: { meta: MEDIA_STATUS_META, desc: MEDIA_STATUS_DESC },
    BOOKS: { meta: BOOK_STATUS_META, desc: BOOK_STATUS_DESC },
    GAMES: { meta: GAME_STATUS_META, desc: GAME_STATUS_DESC },
    MUSIC: { meta: MUSIC_STATUS_META, desc: MUSIC_STATUS_DESC },
    PODCASTS: { meta: PODCAST_STATUS_META, desc: PODCAST_STATUS_DESC },
  };

  const TONES: Record<StatusTone, string> = {
    idle: "bg-surface-2 text-dim",
    active: "bg-accent/12 text-accent",
    paused: "bg-surface-2 text-soft",
    done: "bg-success/12 text-success",
    dropped: "bg-danger/10 text-danger",
  };

  const look = $derived(STATUS_LOOKS[domain][status]);
  const label = $derived(TEXTS[domain].meta[status].label);
  const description = $derived(TEXTS[domain].desc[status]);
</script>

<span
  title={description}
  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold {TONES[
    look.tone
  ]} {cls}">
  <span data-status-icon={look.icon}>
    <Icon name={look.icon} class="h-3.5 w-3.5" />
  </span>
  {label}
</span>
