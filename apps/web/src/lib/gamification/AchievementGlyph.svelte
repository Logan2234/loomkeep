<script lang="ts">
  import type { AchievementGlyphName } from "./achievement-glyphs.js";

  // The picture struck on a medal. Same grid and stroke as `Icon`, with a
  // light tint: a medal is large enough to give it some body.
  let {
    name,
    class: cls = "h-5 w-5",
  }: { name: AchievementGlyphName; class?: string } = $props();
</script>

<svg
  data-glyph={name}
  class={cls}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.9"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true">
  {#if name === "first_episode"}
    <path
      class="tint"
      d="M3 8v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2c0-2.5-2-3.4-4.5-4C14 12.3 12.5 10 11.5 7L8.8 8.7C7 9.6 5 9.3 3 8Z" />
    <path d="M3 15.7h18M12.6 9.7l-1.9 1.1M14.3 12l-1.5 1.5" />
  {:else if name === "cinephile"}
    <circle class="tint" cx="11.5" cy="11.5" r="8.7" />
    <circle class="solid" cx="11.5" cy="11.5" r="1.2" />
    <circle cx="11.5" cy="6.7" r="1.5" />
    <circle cx="16.3" cy="11.5" r="1.5" />
    <circle cx="6.7" cy="11.5" r="1.5" />
    <circle cx="11.5" cy="16.3" r="1.5" />
    <path d="M11.5 20.2H21" />
  {:else if name === "episode_watcher"}
    <path d="M5.5 9.5V7a3.5 3.5 0 0 1 3.5-3.5h6A3.5 3.5 0 0 1 18.5 7v2.5" />
    <path
      class="tint"
      d="M2.8 11.8a2.1 2.1 0 0 1 4.2 0V14.5h10v-2.7a2.1 2.1 0 0 1 4.2 0V17a2 2 0 0 1-2 2H4.8a2 2 0 0 1-2-2Z" />
    <path d="M6 19v2M18 19v2" />
  {:else if name === "series_finisher"}
    <path d="M2.5 3h19M2.5 21h19" />
    <path
      class="tint"
      d="M3.5 3v14.5C6.5 15.5 8.5 10 8.8 3ZM20.5 3v14.5c-3-2-5-7.5-5.3-14.5Z" />
    <path
      class="solid"
      d="M12 9.5l1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z" />
  {:else if name === "book_finisher"}
    <path
      class="tint"
      d="M5 5a2 2 0 0 1 2-2h6.3a2.7 2.7 0 0 0 2.5 3.4A2.7 2.7 0 0 0 19 9.2V21H7a2 2 0 0 1-2-2Z" />
    <path d="M5 19a2 2 0 0 1 2-2h12" />
    <circle class="solid" cx="19.3" cy="5" r="1.1" />
    <circle class="solid" cx="17" cy="2.8" r=".8" />
  {:else if name === "game_finisher"}
    <path class="tint" d="M5.5 21V10.5h2.6v2h2.6v-2h2.6v2h2.6v-2h2.6V21Z" />
    <path d="M10.3 21v-2.6a1.7 1.7 0 0 1 3.4 0V21M12 10.5V2.8l5 1.9-5 1.9" />
  {:else if name === "pages_reader"}
    <path
      class="tint"
      d="M12 10C10 8.3 7 7.7 2.5 7.7V19c4.5 0 7.5.6 9.5 2.2 2-1.6 5-2.2 9.5-2.2V7.7C17 7.7 14 8.3 12 10Z" />
    <path
      d="M12 10v11.2M12 10c.3-3.2 1.7-5.8 4.7-7.5v5.7M12 10C11.7 7.2 10.5 5 8 3.3v4.9" />
  {:else if name === "hours_played"}
    <path
      class="tint"
      d="M7.6 6.5h8.8a5 5 0 0 1 4.9 4l.9 4.5a2.8 2.8 0 0 1-4.8 2.5l-1.7-1.8H8.3l-1.7 1.8a2.8 2.8 0 0 1-4.8-2.5l.9-4.5a5 5 0 0 1 4.9-4Z" />
    <path d="M8.2 9.3v3.4M6.5 11h3.4" />
    <circle class="solid" cx="14.6" cy="12.2" r="1.1" />
    <circle class="solid" cx="17" cy="9.9" r="1.1" />
  {:else if name === "first_podcast_episode"}
    <rect class="tint" x="8.5" y="2.5" width="7" height="12" rx="3.5" />
    <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8.5 21.5h7" />
    <path d="M12 6v4.5M10.8 7l1.2-1" />
  {:else if name === "podcast_listener"}
    <path
      class="tint"
      d="M7 9.5a5.5 5.5 0 0 1 11 0c0 3.7-3.3 4.4-3.9 7.3-.5 2.6-1.7 4.4-3.8 4.4A3.3 3.3 0 0 1 7 18" />
    <path d="M10 10a2.5 2.5 0 0 1 5 0c0 1.8-2 2-2 3.8M3.5 6.5v6M20.8 6.5v6" />
  {:else if name === "podcast_hours"}
    <path d="M3.5 15v-2.5a8.5 8.5 0 0 1 17 0V15" />
    <rect class="tint" x="2.5" y="14" width="4.5" height="7" rx="1.8" />
    <rect class="tint" x="17" y="14" width="4.5" height="7" rx="1.8" />
    <path d="M12 9.5v4.2l2.4 1.5" />
  {:else if name === "marathon"}
    <path
      class="tint"
      d="M5.3 10h13.4l-1.6 10a1.5 1.5 0 0 1-1.5 1.3H8.4A1.5 1.5 0 0 1 6.9 20Z" />
    <path
      d="M9.8 10l.7 11.3M14.2 10l-.7 11.3M5.3 10A2.6 2.6 0 0 1 7 5.6a3.4 3.4 0 0 1 5-2 3.4 3.4 0 0 1 5 2A2.6 2.6 0 0 1 18.7 10" />
  {:else if name === "night_owl"}
    <path
      class="tint"
      d="M4.5 3.5 8 5.3a9.5 9.5 0 0 1 8 0l3.5-1.8V13.5a7.5 7.5 0 0 1-15 0Z" />
    <circle cx="8.8" cy="10.5" r="2.5" />
    <circle cx="15.2" cy="10.5" r="2.5" />
    <circle class="solid" cx="8.8" cy="10.5" r=".9" />
    <circle class="solid" cx="15.2" cy="10.5" r=".9" />
    <path class="solid" d="M10.9 13.5h2.2L12 15.8Z" />
  {:else if name === "early_bird"}
    <path class="tint" d="M6.5 17.5a5.5 5.5 0 0 1 11 0Z" />
    <path d="M2.8 17.5h18.4M8 21h8M12 5v3.5M4.3 8.8l2.2 2M19.7 8.8l-2.2 2" />
  {:else if name === "streak"}
    <path
      d="M12.3 2.9c.4 3.6 6 5.4 6 11.3a6.3 6.3 0 0 1-12.6.1c0-2.3 1-4 2.3-5.3.3 1.5.9 2.4 1.9 2.9-.2-3.5.5-6.7 2.4-9Z" />
    <path
      class="solid"
      d="M12 19.3a2.6 2.6 0 0 1-2.6-2.6c0-1.5 1.3-2.2 2.1-3.7 1.5 1 3.1 2.1 3.1 3.7a2.6 2.6 0 0 1-2.6 2.6Z" />
  {:else if name === "world_tour"}
    <circle class="tint" cx="11" cy="9.5" r="6.2" />
    <path
      d="M8 4.2c1.2 1.7 3.6 1.1 4 2.9.3 1.5-2.3 1.5-2.6 3-.2 1.2 1.3 1.7 1 5.2M16.8 7.5c-1.7-.2-2.7.8-2.4 2.2.2 1 1 1.5 1.2 3M17.6 2.8a9.4 9.4 0 0 1-13.2 13.3M11 18.9v2.4M7.5 21.3h7" />
  {:else if name === "decades"}
    <path d="M4 12.5a8.3 8.3 0 1 1 2.5 5.7" />
    <path d="M2.5 8.8 4 12.7l3.9-1.4M12.3 7.5v5l3.4 2" />
  {:else if name === "genres"}
    <path
      class="tint"
      d="M12 3a9 9 0 1 0 0 18c1.7 0 2.3-1.2 1.7-2.6-.7-1.6.3-3 2-3H18a3 3 0 0 0 3-3C21 7 17 3 12 3Z" />
    <circle class="solid" cx="7.5" cy="12.5" r="1.3" />
    <circle class="solid" cx="9.7" cy="7.8" r="1.3" />
    <circle class="solid" cx="15" cy="7.8" r="1.3" />
  {:else if name === "omnivore"}
    <path d="M4.5 3v4.5a3 3 0 0 0 6 0V3M7.5 3v18" />
    <path class="tint" d="M15.5 13.5V3c2.8 1.2 4 5 4 10.5Z" />
    <path d="M15.5 13.5V21" />
  {:else if name === "big_screen"}
    <rect class="tint" x="2.5" y="3" width="19" height="10.5" rx="2" />
    <path class="solid" d="M10.3 5.7v5.1l4.5-2.55Z" />
    <path
      d="M2.8 21a2.7 2.7 0 0 1 5.4 0M9.3 21a2.7 2.7 0 0 1 5.4 0M15.8 21a2.7 2.7 0 0 1 5.4 0" />
  {:else if name === "saga_finisher"}
    <rect x="3" y="3.5" width="5.5" height="17" rx="1.3" />
    <rect x="9.25" y="3.5" width="5.5" height="17" rx="1.3" />
    <rect x="15.5" y="3.5" width="5.5" height="17" rx="1.3" />
    <path
      class="tint"
      stroke="none"
      d="M3 15 8.5 8.5 12 12.5l3.5-3L21 15v5.5H3Z" />
    <path d="M3 15 8.5 8.5M9.25 9.3 14.75 10.2M15.5 9.5 21 15" />
  {:else if name === "worth_the_wait"}
    <path
      d="M6 3h12M6 21h12M7.5 3v3.5a3 3 0 0 0 1.1 2.3L12 12l3.4-3.2a3 3 0 0 0 1.1-2.3V3M7.5 21v-3.5a3 3 0 0 1 1.1-2.3L12 12l3.4 3.2a3 3 0 0 1 1.1 2.3V21" />
    <path class="solid" d="M9 21c0-2.2 1.5-3.7 3-3.7s3 1.5 3 3.7Z" />
  {:else if name === "well_rounded"}
    <path d="M12 3v17.5M8 20.5h8M4.8 6.5h14.4" />
    <path
      class="tint"
      d="M4.8 6.5 2 13.5a2.9 2.9 0 0 0 5.6 0ZM19.2 6.5l-2.8 7a2.9 2.9 0 0 0 5.6 0Z" />
  {:else if name === "halloween"}
    <path
      class="tint"
      d="M12 6.5C9.5 5.3 3 6 3 13.2 3 18 6 20.8 9 20.8c1.2 0 2-.4 3-.4s1.8.4 3 .4c3 0 6-2.8 6-7.6C21 6 14.5 5.3 12 6.5Z" />
    <path d="M12 6.5c0-1.8.8-3 2.3-3.7" />
    <path
      class="solid"
      d="M7 12.2 8.7 9.7l1.7 2.5ZM13.6 12.2l1.7-2.5 1.7 2.5ZM6.8 14.5l2.1 1 1.6-1 1.5 1 1.5-1 1.6 1 2.1-1c-.4 2.4-2.5 3.7-5.2 3.7s-4.8-1.3-5.2-3.7Z" />
  {:else if name === "contemporary"}
    <path class="tint" d="M11.5 10.5V3a7.5 7.5 0 0 1 7.7 7.5Z" />
    <path
      d="M4.5 10.5h14.7c0 3.8-3 6.3-7.3 6.3s-7.4-2.5-7.4-6.3Zm0 0L3.3 7.3H1.8" />
    <circle cx="8" cy="19.7" r="1.6" />
    <circle cx="15.8" cy="19.7" r="1.6" />
  {:else if name === "new_year_finish"}
    <path d="M8.5 3h7l-.6 7.5a2.9 2.9 0 0 1-5.8 0ZM12 13.3V21M8.8 21h6.4" />
    <path
      class="solid"
      d="M8.8 7h6.4l-.3 3.5a2.9 2.9 0 0 1-5.8 0Z"
      opacity=".5" />
    <path d="M4.3 4.5l1.5 1.2M3 9.5h2M19.7 4.5l-1.5 1.2M21 9.5h-2" />
  {:else if name === "first_comment"}
    <path
      class="tint"
      d="M7 3.5h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-4.3l-3.9 3.2a.8.8 0 0 1-1.3-.6V17.5H7a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4Z" />
    <path d="M10.7 8.3 12.5 7v7" />
  {:else if name === "chatterbox"}
    <path
      class="tint"
      d="M5.5 3h7A3.5 3.5 0 0 1 16 6.5v2a3.5 3.5 0 0 1-3.5 3.5H9l-3 2.7V12h-.5A3.5 3.5 0 0 1 2 8.5v-2A3.5 3.5 0 0 1 5.5 3Z" />
    <path
      d="M19 9.3a3.5 3.5 0 0 1 3 3.5v2a3.5 3.5 0 0 1-3.5 3.5H18V21l-3-2.7h-3a3.5 3.5 0 0 1-3-1.7" />
    <circle class="solid" cx="6" cy="7.5" r=".95" />
    <circle class="solid" cx="9" cy="7.5" r=".95" />
    <circle class="solid" cx="12" cy="7.5" r=".95" />
  {:else if name === "crowd_favorite"}
    <path
      class="tint"
      d="M12 21.5c-4.7-3.2-7.5-5.7-7.5-8.7a3.8 3.8 0 0 1 7.5-1 3.8 3.8 0 0 1 7.5 1c0 3-2.8 5.5-7.5 8.7Z" />
    <path
      class="solid"
      d="M8.3 7 7.5 2.8 10 4.3 12 1.8l2 2.5 2.5-1.5L15.7 7Z" />
  {:else if name === "standing_ovation"}
    <circle class="tint" cx="12" cy="8.3" r="2.6" />
    <path
      d="M5 5.5c.3 4 2.5 6.8 5 7.8v7.5M19 5.5c-.3 4-2.5 6.8-5 7.8v7.5M12 16.5v4.3M12 1.8v1.4M7.8 2.5l.6 1.3M16.2 2.5l-.6 1.3" />
  {:else if name === "first_list"}
    <path
      d="M9 4.5H7A2.5 2.5 0 0 0 4.5 7v11.5A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V7A2.5 2.5 0 0 0 17 4.5h-2" />
    <rect class="tint" x="9" y="2.5" width="6" height="4" rx="1.3" />
    <path d="M8 11.5l1.3 1.3 2.3-2.6M14.5 11.5H16M8 16.5h8" />
  {:else if name === "curator"}
    <path d="M7 7l5-4.5L17 7" />
    <rect class="tint" x="3" y="7" width="18" height="13.5" rx="1.6" />
    <path d="M5.8 17.5l4-4.8 3 3.3 1.9-2 3.5 3.5" />
    <circle class="solid" cx="16" cy="11" r="1.3" />
  {:else if name === "followers"}
    <path
      class="tint"
      d="M4.5 3.5v8.7a7.5 7.5 0 0 0 15 0V3.5h-4.8v8.7a2.7 2.7 0 0 1-5.4 0V3.5Z" />
    <path d="M4.5 7.5h4.8M14.7 7.5h4.8M12 3.5v2M12 8v.5" />
  {:else if name === "has_friends"}
    <circle class="tint" cx="6.8" cy="11" r="2.9" />
    <circle class="tint" cx="17.2" cy="11" r="2.9" />
    <path
      d="M2 20.5c.2-3.2 2-5 4.8-5 2.6 0 4 1.4 5.2 3.5 1.2-2.1 2.6-3.5 5.2-3.5 2.8 0 4.6 1.8 4.8 5" />
    <path
      class="solid"
      d="M12 8.2C10 6.9 9.2 5.9 9.2 4.7a1.5 1.5 0 0 1 2.8-.7 1.5 1.5 0 0 1 2.8.7c0 1.2-.8 2.2-2.8 3.5Z" />
  {:else if name === "one_sided"}
    <path
      class="tint"
      d="M12 20.5C7 17 4 14.2 4 11a4 4 0 0 1 8-1.2A4 4 0 0 1 20 11c0 3.2-3 6-8 9.5Z" />
    <path d="M12 9.8l-2 2.7 3.5 1.7-2 3" />
  {:else if name === "locked_down"}
    <path
      class="tint"
      d="M12 2.8l7.5 2.7V11c0 5-3 8.3-7.5 10.2C7.5 19.3 4.5 16 4.5 11V5.5Z" />
    <circle class="solid" cx="12" cy="10" r="2" />
    <path d="M12 11v4.3" stroke-width="2.2" />
  {:else if name === "member_since"}
    <path
      class="tint"
      d="M8 16a4.3 4.3 0 0 1-3.5-6.7A4.2 4.2 0 0 1 8 4.5a4.7 4.7 0 0 1 8 0 4.2 4.2 0 0 1 3.5 4.8A4.3 4.3 0 0 1 16 16Z" />
    <path d="M12 21.3V10M12 15l3-2.5M12 12.7 9.8 11M8 21.3h8" />
  {:else if name === "fresh_start"}
    <path
      class="tint"
      d="M4.5 11.5h15v8A1.5 1.5 0 0 1 18 21H6a1.5 1.5 0 0 1-1.5-1.5Z" />
    <path
      d="M4.5 11.5 2.3 8M19.5 11.5 21.7 8M12 2.5v6.3M9.3 6.3 12 9l2.7-2.7M9.8 16.5h4.4" />
  {:else if name === "profile_complete"}
    <path d="M10 7V3.5h4V7" />
    <rect class="tint" x="3" y="7" width="18" height="13.5" rx="2.5" />
    <circle class="solid" cx="8.7" cy="12" r="1.9" />
    <path
      d="M5.9 17c.3-1.7 1.3-2.4 2.8-2.4s2.5.7 2.8 2.4M14.5 12H18M14.5 15.8H18" />
  {:else if name === "premiere_seance"}
    <g transform="rotate(-14 12 12)">
      <path
        class="tint"
        d="M2.5 6.5h19v3.4a2.2 2.2 0 0 0 0 4.2v3.4h-19v-3.4a2.2 2.2 0 0 0 0-4.2Z" />
      <path d="M16 6.5v1.3M16 10.3v1M16 13v1M16 16.2v1.3" />
      <path
        class="solid"
        d="M9.3 8.8l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3L6 11.2l2.3-.3Z" />
    </g>
  {:else if name === "no_favorites"}
    <path
      class="tint"
      stroke-dasharray="2.2 2.8"
      d="M12 20.5C7 17 4 14.2 4 11a4 4 0 0 1 8-1.2A4 4 0 0 1 20 11c0 3.2-3 6-8 9.5Z" />
    <path d="M4 4l16 16" />
  {:else if name === "full_inventory"}
    <path
      class="tint"
      d="M3.5 10.8A5.3 5.3 0 0 1 8.8 5.5h6.4a5.3 5.3 0 0 1 5.3 5.3v8.4a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3Z" />
    <path d="M3.5 12h6.3M14.2 12h6.3" />
    <rect x="9.8" y="10" width="4.4" height="4.7" rx="1.2" />
    <path class="solid" d="M11.3 12h1.4v1.3h-1.4Z" />
  {:else if name === "guilty_pleasure"}
    <path
      class="tint"
      d="M6.3 13.5h11.4l-1.3 6.3a1.5 1.5 0 0 1-1.5 1.2H9.1a1.5 1.5 0 0 1-1.5-1.2Z" />
    <path
      d="M10.2 13.5l.5 7.5M13.8 13.5l-.5 7.5M6.3 13.5a2.5 2.5 0 0 1-.3-4.8A2.7 2.7 0 0 1 8.5 6h7A2.7 2.7 0 0 1 18 8.7a2.5 2.5 0 0 1-.3 4.8" />
    <circle class="solid" cx="12" cy="4" r="1.8" />
  {:else if name === "hidden_gem"}
    <path class="tint" d="M7 4h10l4.3 5.8L12 20.5 2.7 9.8Z" />
    <path d="M2.7 9.8h18.6M12 20.5 8.3 9.8 12 4l3.7 5.8Z" />
  {:else if name === "full_circle"}
    <path d="M20.3 13.5A8.5 8.5 0 1 1 18 6M18.5 2.3V6.5h-4.2" />
    <path d="M9.8 16.5v-9" />
    <path class="solid" d="M9.8 7.5l5.7 2.3-5.7 2.4Z" />
  {:else if name === "cult_film"}
    <rect class="tint" x="2" y="5.5" width="20" height="13" rx="2" />
    <circle cx="7.7" cy="12.5" r="2.3" />
    <circle cx="16.3" cy="12.5" r="2.3" />
    <path d="M10 12.5h4M6 8.5h12M8.5 18.5v-1h7v1" />
  {:else if name === "bedside_book"}
    <path class="tint" d="M8.3 2.5h7.4L18 9H6Z" />
    <path
      d="M12 9v5.5M3.5 15.5c3-.9 6.3-.6 8.5 1 2.2-1.6 5.5-1.9 8.5-1V20c-3-.9-6.3-.6-8.5 1-2.2-1.6-5.5-1.9-8.5-1ZM12 16.5V21" />
  {:else if name === "comfort_game"}
    <path
      class="tint"
      d="M8 2.5h8A2.5 2.5 0 0 1 18.5 5v11.5a5 5 0 0 1-5 5H8A2.5 2.5 0 0 1 5.5 19V5A2.5 2.5 0 0 1 8 2.5Z" />
    <rect x="8" y="5" width="8" height="6.5" rx="1" />
    <path
      class="solid"
      d="M12 10.5c-1.7-1.1-2.4-1.9-2.4-2.9A1.3 1.3 0 0 1 12 7a1.3 1.3 0 0 1 2.4.6c0 1-.7 1.8-2.4 2.9Z" />
    <path d="M9.5 14.3v3M8 15.8h3" />
    <circle class="solid" cx="15.3" cy="14.8" r="1.1" />
    <circle class="solid" cx="13.7" cy="17.5" r="1.1" />
  {:else if name === "repeat_album"}
    <circle class="tint" cx="10" cy="13.5" r="7.8" />
    <circle cx="10" cy="13.5" r="2.5" />
    <circle class="solid" cx="10" cy="13.5" r=".8" />
    <path d="M5.3 13.5A4.7 4.7 0 0 1 10 8.8M20.5 3v8.5l-4.3 4.3" />
    <circle class="solid" cx="20.5" cy="3.5" r="1.5" />
  {:else if name === "faithful_listener"}
    <rect class="tint" x="4.5" y="2.5" width="6.5" height="11" rx="3.25" />
    <path d="M2 10.5a5.8 5.8 0 0 0 9.5 4.4M7.7 16.5v4.5M5 21h5.5" />
    <path
      class="solid"
      d="M17 20.5c-3-2-4.3-3.5-4.3-5.2a2.3 2.3 0 0 1 4.3-1.1 2.3 2.3 0 0 1 4.3 1.1c0 1.7-1.3 3.2-4.3 5.2Z" />
  {:else if name === "podcast_marathon"}
    <circle class="tint" cx="12" cy="13.5" r="8" />
    <path
      d="M9.5 2.5h5M12 2.5v3M18.5 6.8l1.4-1.4M8.4 12.2v2.6M12 10v7M15.6 12.2v2.6" />
  {:else if name === "anniversary"}
    <path class="tint" d="M4 13a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7.5H4Z" />
    <path
      d="M4 15.5c1.3 1.6 2.7 1.6 4 0 1.3 1.6 2.7 1.6 4 0 1.3 1.6 2.7 1.6 4 0 1.3 1.6 2.7 1.6 4 0M2.5 20.5h19M12 11V7.5" />
    <path
      class="solid"
      d="M12 2c1.3 1.5 1.8 2.3 1.8 3.2a1.8 1.8 0 0 1-3.6 0C10.2 4.3 10.7 3.5 12 2Z" />
  {:else if name === "welcome_back"}
    <path
      d="M2.8 21h18.4M8.5 21H5.5V4.5A1.5 1.5 0 0 1 7 3h10a1.5 1.5 0 0 1 1.5 1.5V21" />
    <path class="tint" d="M8.5 5.5 15.5 3v18l-7-2.3Z" />
    <circle class="solid" cx="13.3" cy="12.3" r="1.1" />
  {:else if name === "phoenix"}
    <path
      class="tint"
      d="M11 15.5C5.8 15.5 2.3 11.5 2.3 4.5c2 2.3 4.7 2.7 6.2 4.6.7 1 1.2 1.9 2 2.3V7.7a2 2 0 0 1 3.3-1.5l1.9.9-1.7 1v3.3c.8-.4 1.3-1.3 2-2.3.7-.9 1.7-1.5 2.7-2.1 1.2-.7 2.2-1.3 3-2.5 0 7-3.5 11-8.7 11" />
    <path
      d="M11 15.5c0 2.3-1 4.2-2.7 6 2 0 3.2-.7 3.7-2 .5 1.3 1.7 2 3.7 2-1.7-1.8-2.7-3.7-2.7-6" />
  {:else if name === "double_life"}
    <path
      class="tint"
      d="M2.5 8.5c3.5-2.3 6.5-1.8 9.5.3 3-2.1 6-2.6 9.5-.3 0 5.3-2 8.5-5.2 8.5-2 0-3.3-1.3-4.3-3-1 1.7-2.3 3-4.3 3-3.2 0-5.2-3.2-5.2-8.5Z" />
    <path
      class="solid"
      d="M5.5 10.8c1.5-1 3.2-.7 4.2.9-1.5 1-3.4.8-4.2-.9ZM18.5 10.8c-1.5-1-3.2-.7-4.2.9 1.5 1 3.4.8 4.2-.9Z" />
  {:else if name === "icebreaker"}
    <path d="M7 10.5l2.2-5 2.5 1.2L14 3l3.5 7.5" />
    <path d="M1.8 10.5h20.4" />
    <path class="tint" d="M4.5 10.5 7 17l4.5 4 5-3 3-7.5Z" />
    <path d="M12.5 6.5l-1.3 4 2.3 2.7-1.5 3" />
  {:else if name === "first_take"}
    <path class="tint" d="M3 10.5h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    <path
      d="M3 10.5 2.3 6.8l17.2-3.6.8 3.7ZM7.5 5.7l2.2 3.4M13 4.6l2.2 3.3M10.9 14.5l1.6-1.2v5" />
  {:else if name === "curious_cat"}
    <path
      class="tint"
      d="M4 3.5l4.3 3a10 10 0 0 1 7.4 0l4.3-3V13a8 8 0 0 1-16 0Z" />
    <path class="solid" d="M10.9 14h2.2L12 15.4Z" />
    <path d="M8.7 10.3v1.2M15.3 10.3v1.2" stroke-width="2.3" />
    <path
      d="M12 15.4c-.4 1.2-1.3 1.7-2.3 1.5M12 15.4c.4 1.2 1.3 1.7 2.3 1.5M1.8 13.2l3.7.6M22.2 13.2l-3.7.6" />
  {/if}
</svg>

<style>
  .tint {
    fill: currentColor;
    fill-opacity: 0.28;
  }

  .solid {
    fill: currentColor;
    stroke: none;
  }
</style>
