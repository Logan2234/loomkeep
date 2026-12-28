<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";

  let { name, class: cls = "h-5 w-5" }: { name: IconName; class?: string } =
    $props();
</script>

<svg
  data-icon={name}
  class={cls}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true">
  {#if name === "home"}
    <path
      d="M4 10.9a2 2 0 0 1 .7-1.5l6-5.1a2 2 0 0 1 2.6 0l6 5.1a2 2 0 0 1 .7 1.5V18a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18Z" />
    <path d="M9.5 20.5V16a2.5 2.5 0 0 1 5 0v4.5" />
  {:else if name === "library"}
    <rect x="3.5" y="4" width="5" height="16.5" rx="1.6" />
    <rect x="8.5" y="7" width="4.5" height="13.5" rx="1.6" />
    <rect
      x="14.7"
      y="5.2"
      width="4.5"
      height="15"
      rx="1.6"
      transform="rotate(-12 17 12.7)" />
  {:else if name === "search"}
    <circle cx="10.75" cy="10.75" r="7.25" />
    <path d="M20.5 20.5 16 16" />
  {:else if name === "calendar"}
    <rect x="3" y="4.5" width="18" height="16.5" rx="3.5" />
    <path d="M3 10h18M8 2.75v3.5M16 2.75v3.5" />
    <circle cx="16" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
  {:else if name === "stats"}
    <rect x="3.5" y="12.5" width="4.4" height="8" rx="1.8" />
    <rect x="9.8" y="3.5" width="4.4" height="17" rx="1.8" />
    <rect x="16.1" y="8.5" width="4.4" height="12" rx="1.8" />
  {:else if name === "user"}
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c.6-3.7 3.5-5.8 7.5-5.8s6.9 2.1 7.5 5.8" />
  {:else if name === "user-minus"}
    <circle cx="9.2" cy="8" r="3.7" />
    <path d="M3 20c.5-3.5 2.9-5.5 6.2-5.5s5.7 2 6.2 5.5" />
    <path d="M15.5 11h6" />
  {:else if name === "forward"}
    <path d="m15 5 6 6-6 6" />
    <path d="M21 11H11a7 7 0 0 0-7 7v1" />
  {:else if name === "mark-unread"}
    <path d="M20 12v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h9" />
    <path d="m4 7 8 6 4-3" />
    <circle cx="19" cy="6" r="2.5" fill="currentColor" stroke="none" />
  {:else if name === "smile"}
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
    <path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6" />
  {:else if name === "users"}
    <circle cx="9.2" cy="8" r="3.7" />
    <path d="M3 20c.5-3.5 2.9-5.5 6.2-5.5s5.7 2 6.2 5.5" />
    <path d="M16 4.6a3.7 3.7 0 0 1 0 6.8M18.2 14.9c1.5.8 2.5 2.5 2.8 5.1" />
  {:else if name === "activity"}
    <path
      d="M3 12h3a1.5 1.5 0 0 0 1.43-1.05L9.25 5a.6.6 0 0 1 1.15.03l3.45 14a.6.6 0 0 0 1.15.03l1.92-6A1.5 1.5 0 0 1 18.35 12H21" />
  {:else if name === "menu"}
    <path d="M4 6h16M4 12h16M4 18h16" />
  {:else if name === "sun"}
    <circle cx="12" cy="12" r="4" />
    <path
      d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  {:else if name === "moon"}
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  {:else if name === "check"}
    <path d="M5 12.5 10 17.5 20 6.5" />
  {:else if name === "star"}
    <path
      d="M11.31 4.55Q12 3 12.69 4.55L14.28 8.14Q14.65 8.96 15.54 9.05L19.44 9.46Q21.13 9.63 19.87 10.77L16.95 13.39Q16.28 13.99 16.47 14.87L17.29 18.7Q17.64 20.37 16.17 19.51L12.78 17.55Q12 17.1 11.22 17.55L7.83 19.51Q6.36 20.37 6.71 18.7L7.53 14.87Q7.72 13.99 7.05 13.39L4.13 10.77Q2.87 9.63 4.56 9.46L8.46 9.05Q9.35 8.96 9.72 8.14Z" />
  {:else if name === "gamepad"}
    <path
      d="M7.6 6.5h8.8a5 5 0 0 1 4.9 4l.9 4.5a2.8 2.8 0 0 1-4.8 2.5L15.7 15.7H8.3L6.6 17.5a2.8 2.8 0 0 1-4.8-2.5l.9-4.5a5 5 0 0 1 4.9-4Z" />
    <path d="M8.2 9.3v3.4M6.5 11h3.4" />
    <circle cx="14.6" cy="12.2" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="17" cy="9.9" r="1.1" fill="currentColor" stroke="none" />
  {:else if name === "book"}
    <path
      d="M5 18.5V6a3 3 0 0 1 3-3h9.5A1.5 1.5 0 0 1 19 4.5V21H7.5A2.5 2.5 0 0 1 5 18.5 2.5 2.5 0 0 1 7.5 16H19" />
    <path d="M9.5 7.5h5" />
  {:else if name === "book-open"}
    <path
      d="M12 6.5C10.2 5 7.6 4.3 4.4 4.3A1.4 1.4 0 0 0 3 5.7v11A1.4 1.4 0 0 0 4.4 18.1c3.2 0 5.8.7 7.6 2.2 1.8-1.5 4.4-2.2 7.6-2.2a1.4 1.4 0 0 0 1.4-1.4v-11a1.4 1.4 0 0 0-1.4-1.4c-3.2 0-5.8.7-7.6 2.2Z" />
    <path d="M12 6.5v13.8" />
  {:else if name === "info"}
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7h.01" />
  {:else if name === "chevron-left"}
    <path d="M15 6l-6 6 6 6" />
  {:else if name === "chevron-right"}
    <path d="M9 6l6 6-6 6" />
  {:else if name === "chevron-up"}
    <path d="M6 15l6-6 6 6" />
  {:else if name === "chevron-down"}
    <path d="M6 9l6 6 6-6" />
  {:else if name === "download"}
    <!-- Two strokes: over a file to drop, the arrow falls into the tray. -->
    <path d="M12 3.5V15M7.5 10.5 12 15l4.5-4.5" />
    <path d="M4 16.5v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1" />
  {:else if name === "bell"}
    <path
      d="M6 9.5a6 6 0 0 1 12 0c0 3 .7 4.6 1.6 5.7.6.8.1 1.8-.9 1.8H5.3c-1 0-1.5-1-.9-1.8.9-1.1 1.6-2.7 1.6-5.7Z" />
    <path d="M9.8 20.2a2.5 2.5 0 0 0 4.4 0" />
  {:else if name === "bell-off"}
    <path
      d="M6 9.5a6 6 0 0 1 12 0c0 3 .7 4.6 1.6 5.7.6.8.1 1.8-.9 1.8H5.3c-1 0-1.5-1-.9-1.8.9-1.1 1.6-2.7 1.6-5.7Z" />
    <path d="M9.8 20.2a2.5 2.5 0 0 0 4.4 0M3.5 3.5l17 17" />
  {:else if name === "smartphone"}
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
    <path d="M11 18h2" />
  {:else if name === "monitor"}
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  {:else if name === "plus"}
    <path d="M12 5v14M5 12h14" />
  {:else if name === "minus"}
    <path d="M5 12h14" />
  {:else if name === "trash"}
    <path
      d="M4 6.5h16M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5" />
    <path
      d="M6 6.5l.75 11.7A2.5 2.5 0 0 0 9.25 20.5h5.5a2.5 2.5 0 0 0 2.5-2.3L18 6.5M10.2 10.5v6M13.8 10.5v6" />
  {:else if name === "x"}
    <path d="M6 6l12 12M18 6 6 18" />
  {:else if name === "eye"}
    <path
      d="M2.7 13a2 2 0 0 1 0-2C4.7 7.5 8 5.5 12 5.5s7.3 2 9.3 5.5a2 2 0 0 1 0 2c-2 3.5-5.3 5.5-9.3 5.5S4.7 16.5 2.7 13Z" />
    <circle cx="12" cy="12" r="3" />
  {:else if name === "eye-off"}
    <path
      d="M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M7.4 7.6C4.7 9.1 3 12 3 12s3.5 7 10 7c1.6 0 3-.4 4.2-1M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7s-.8 1.6-2.3 3.1" />
  {:else if name === "shield"}
    <path
      d="M11.3 3.3a2 2 0 0 1 1.4 0l5.5 2A2 2 0 0 1 19.5 7.2v4.3c0 4.5-3 7.9-7.5 9.5-4.5-1.6-7.5-5-7.5-9.5V7.2a2 2 0 0 1 1.3-1.9Z" />
    <path d="m8.7 12 2.3 2.3 4.3-4.5" />
  {:else if name === "mail"}
    <rect x="3" y="4.5" width="18" height="15" rx="3" />
    <path d="m3.5 7.7 6.9 5a2.7 2.7 0 0 0 3.2 0l6.9-5" />
  {:else if name === "database"}
    <ellipse cx="12" cy="6" rx="7.5" ry="2.75" />
    <path
      d="M4.5 6v12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V6M4.5 12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75" />
  {:else if name === "gauge"}
    <path d="M5.3 18.5a9 9 0 1 1 13.4 0M12 13.5l3.7-4.5" />
    <circle cx="12" cy="13.5" r="1.6" fill="currentColor" stroke="none" />
  {:else if name === "archive"}
    <rect x="3" y="3.75" width="18" height="5" rx="1.8" />
    <path d="M5 8.75v8.75a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V8.75M10 12.75h4" />
  {:else if name === "music"}
    <path
      d="M9 17.5V6.2a1.5 1.5 0 0 1 1.2-1.47l8-1.6A1.5 1.5 0 0 1 20 4.6v10.9" />
    <circle cx="6.25" cy="17.5" r="2.75" />
    <circle cx="17.25" cy="15.5" r="2.75" />
  {:else if name === "tv"}
    <rect x="3" y="4" width="18" height="13" rx="3" />
    <path d="M8.5 20.5h7" />
    <path
      d="M10.3 8.3a.5.5 0 0 1 .75-.43l3.7 2.2a.5.5 0 0 1 0 .86l-3.7 2.2a.5.5 0 0 1-.75-.43Z"
      fill="currentColor"
      stroke="none" />
  {:else if name === "podcast"}
    <rect x="8.5" y="2.75" width="7" height="11.5" rx="3.5" />
    <path d="M5 11.25a7 7 0 0 0 14 0M12 18.25v3" />
  {:else if name === "boardgame"}
    <path
      d="M12 3.3a2.9 2.9 0 0 1 2.8 3.7c2.9.8 5.9 2.1 5.9 4 0 1.5-1.8 2-4.2 2 .5 1.9 1.5 3.6 2.5 5.2a1.5 1.5 0 0 1-1.3 2.3h-3a1.5 1.5 0 0 1-1.3-.75L12 17.5l-1.4 2.25a1.5 1.5 0 0 1-1.3.75h-3A1.5 1.5 0 0 1 5 18.2c1-1.6 2-3.3 2.5-5.2-2.4 0-4.2-.5-4.2-2 0-1.9 3-3.2 5.9-4A2.9 2.9 0 0 1 12 3.3Z" />
  {:else if name === "manga"}
    <rect x="4" y="3" width="16" height="18" rx="3" />
    <path d="M4 12.2 20 9M12.5 10.5 11 21" />
  {:else if name === "refresh"}
    <g transform="matrix(-1 0 0 1 24 0)">
      <path
        d="M20 10.5A8.2 8.2 0 0 0 5.5 7L4 9M4 4.5V9h4.5M4 13.5A8.2 8.2 0 0 0 18.5 17L20 15M20 19.5V15h-4.5" />
    </g>
  {:else if name === "gear"}
    <path
      d="M9.17 5.66Q10.19 5.24 10.3 4.14L10.35 3.71Q10.48 2.42 11.78 2.42L12.22 2.42Q13.52 2.42 13.65 3.71L13.7 4.14Q13.81 5.24 14.83 5.66L14.48 5.52Q15.5 5.94 16.35 5.24L16.69 4.97Q17.7 4.15 18.62 5.07L18.93 5.38Q19.85 6.3 19.03 7.31L18.76 7.65Q18.06 8.5 18.48 9.52L18.34 9.17Q18.76 10.19 19.86 10.3L20.29 10.35Q21.58 10.48 21.58 11.78L21.58 12.22Q21.58 13.52 20.29 13.65L19.86 13.7Q18.76 13.81 18.34 14.83L18.48 14.48Q18.06 15.5 18.76 16.35L19.03 16.69Q19.85 17.7 18.93 18.62L18.62 18.93Q17.7 19.85 16.69 19.03L16.35 18.76Q15.5 18.06 14.48 18.48L14.83 18.34Q13.81 18.76 13.7 19.86L13.65 20.29Q13.52 21.58 12.22 21.58L11.78 21.58Q10.48 21.58 10.35 20.29L10.3 19.86Q10.19 18.76 9.17 18.34L9.52 18.48Q8.5 18.06 7.65 18.76L7.31 19.03Q6.3 19.85 5.38 18.93L5.07 18.62Q4.15 17.7 4.97 16.69L5.24 16.35Q5.94 15.5 5.52 14.48L5.66 14.83Q5.24 13.81 4.14 13.7L3.71 13.65Q2.42 13.52 2.42 12.22L2.42 11.78Q2.42 10.48 3.71 10.35L4.14 10.3Q5.24 10.19 5.66 9.17L5.52 9.52Q5.94 8.5 5.24 7.65L4.97 7.31Q4.15 6.3 5.07 5.38L5.38 5.07Q6.3 4.15 7.31 4.97L7.65 5.24Q8.5 5.94 9.52 5.52Z" />
    <circle cx="12" cy="12" r="3" />
  {:else if name === "menu-expand" || name === "menu-collapse"}
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M8.75 4v16" />
    <path
      d={name === "menu-expand"
        ? "m13.5 9.25 2.75 2.75-2.75 2.75"
        : "m16.25 9.25L13.5 12l2.75 2.75"} />
  {:else if name === "pin"}
    <!-- Pushpin, tilted as if pressed into a board: "not pinned" state. -->
    <g transform="rotate(45 12 12)">
      <path
        d="M8 3h8M9.5 3v5.5a3 3 0 0 1-1 2.2L7 12.2a1 1 0 0 0 .7 1.8h8.6a1 1 0 0 0 .7-1.8l-1.5-1.5a3 3 0 0 1-1-2.2V3M12 14v7" />
    </g>
  {:else if name === "pin-filled"}
    <!-- Same pushpin, filled: "pinned" state. -->
    <g transform="rotate(45 12 12)">
      <path
        fill="currentColor"
        d="M8 3h8M9.5 3v5.5a3 3 0 0 1-1 2.2L7 12.2a1 1 0 0 0 .7 1.8h8.6a1 1 0 0 0 .7-1.8l-1.5-1.5a3 3 0 0 1-1-2.2V3M12 14v7" />
    </g>
  {:else if name === "message"}
    <path
      d="M7 3.8h10a4 4 0 0 1 4 4v5.7a4 4 0 0 1-4 4h-4.3L8.8 20.7a.8.8 0 0 1-1.3-.6V17.5H7a4 4 0 0 1-4-4V7.8a4 4 0 0 1 4-4Z" />
  {:else if name === "flag"}
    <path
      d="M5 21V4.5M5 5c2.2-1.6 4.6-1.6 7 0s4.8 1.6 7 0v9c-2.2 1.6-4.6 1.6-7 0s-4.8-1.6-7 0" />
  {:else if name === "reply"}
    <path d="M10 5 3 12l7 7" />
    <path d="M3 12h9c4 0 8 2 8 7" />
  {:else if name === "list"}
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none" />
  {:else if name === "edit"}
    <path
      d="M4.9 15.9 16 4.8a2.26 2.26 0 0 1 3.2 3.2L8.1 19.1a2 2 0 0 1-1 .55L3.8 20.2l.55-3.3a2 2 0 0 1 .55-1ZM14 6.8l3.2 3.2" />
  {:else if name === "grip"}
    <circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none" />
  {:else if name === "dots-horizontal"}
    <circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
  {:else if name === "dots-vertical"}
    <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none" />
  {:else if name === "share"}
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4" />
  {:else if name === "qr-code"}
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3M20 14v3h-3M14 20h3v.01M20 20v.01" />
  {:else if name === "camera"}
    <path
      d="M8 6l.9-1.5A2 2 0 0 1 10.6 3.5h2.8a2 2 0 0 1 1.7 1L16 6h2a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z" />
    <circle cx="12" cy="13" r="3.7" />
  {:else if name === "globe"}
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path
      d="M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" />
  {:else if name === "link"}
    <path
      d="M10 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  {:else if name === "logout"}
    <!-- Strokes apart, here and in the timer: one of them moves on hover. -->
    <path d="M10 3.5H7a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h3" />
    <path d="M15.5 16.5 20 12l-4.5-4.5M20 12H9.5" />
  {:else if name === "sparkles"}
    <path
      d="M10.5 4.2c.8 4 2.3 5.5 6.3 6.3-4 .8-5.5 2.3-6.3 6.3-.8-4-2.3-5.5-6.3-6.3 4-.8 5.5-2.3 6.3-6.3Z" />
    <path
      d="M18.5 15.5c.35 1.7 1 2.35 2.7 2.7-1.7.35-2.35 1-2.7 2.7-.35-1.7-1-2.35-2.7-2.7 1.7-.35 2.35-1 2.7-2.7Z" />
  {:else if name === "send"}
    <path
      d="M19.2 3.7 4 8.8a1 1 0 0 0 0 1.9l6.2 2.5a1 1 0 0 1 .6.6l2.5 6.2a1 1 0 0 0 1.9 0L20.3 4.8a.85.85 0 0 0-1.1-1.1ZM10.7 13.3l4-4" />
  {:else if name === "lock"}
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="3" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5M12 14.7v2" />
  {:else if name === "warning"}
    <path
      d="M10.2 4.3 2.9 17.2a2.1 2.1 0 0 0 1.8 3.1h14.6a2.1 2.1 0 0 0 1.8-3.1L13.8 4.3a2.1 2.1 0 0 0-3.6 0ZM12 9.2v4.3" />
    <circle cx="12" cy="16.8" r="1.1" fill="currentColor" stroke="none" />
  {:else if name === "play"}
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.3v7.4l6.5-3.7Z" fill="currentColor" stroke="none" />
  {:else if name === "question"}
    <path d="M9.3 9a2.8 2.8 0 1 1 3.4 3.2c-.8.3-1.2 1-1.2 1.8v.5" />
    <path d="M11.5 18h.01" />
  {:else if name === "trophy"}
    <path d="M7.5 3.5h9V9.5a4.5 4.5 0 0 1-9 0Z" />
    <path
      d="M7.5 5.5H4.5a1 1 0 0 0-1 1A4 4 0 0 0 7.7 10.5M16.5 5.5h3a1 1 0 0 1 1 1 4 4 0 0 1-4.2 4" />
    <path d="M12 14v3.5M8 20.5a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3Z" />
  {:else if name === "flame"}
    <path
      d="M12.3 2.9c.4 3.6 6 5.4 6 11.3a6.3 6.3 0 0 1-12.6.1c0-2.3 1-4 2.3-5.3.3 1.5.9 2.4 1.9 2.9-.2-3.5.5-6.7 2.4-9Z" />
  {:else if name === "compass"}
    <circle cx="12" cy="12" r="9" />
    <path d="m15 9-2 6-6 2 2-6Z" fill="currentColor" stroke="none" />
  {:else if name === "layout"}
    <rect x="3" y="3" width="11" height="8" rx="1.5" />
    <rect x="17" y="3" width="4" height="8" rx="1.5" />
    <rect x="3" y="14" width="5" height="7" rx="1.5" />
    <rect x="11" y="14" width="10" height="7" rx="1.5" />
  {:else if name === "resize"}
    <path d="M20 10v10H10" />
    <path d="M20 20 12 12" />
  {:else if name === "maximize"}
    <path d="M15 3h6v6M9 21H3v-6" />
    <path d="m21 3-7 7M3 21l7-7" />
  {:else if name === "minimize"}
    <path d="M4 14h6v6M20 10h-6V4" />
    <path d="m14 10 7-7M3 21l7-7" />
  {:else if name === "external"}
    <path d="M14 4h6v6" />
    <path d="M20 4 11 13" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  {:else if name === "divider-horizontal"}
    <path d="M3 12h18" />
    <path d="M8 7h8M8 17h8" opacity="0.45" />
  {:else if name === "divider-vertical"}
    <path d="M12 3v18" />
    <path d="M7 8v8M17 8v8" opacity="0.45" />
  {:else if name === "hourglass"}
    <path
      d="M6 3.5h12M6 20.5h12M7.5 3.5v3.3a3 3 0 0 0 1.1 2.3L12 12l3.4-2.9a3 3 0 0 0 1.1-2.3V3.5M7.5 20.5v-3.3a3 3 0 0 1 1.1-2.3L12 12l3.4 2.9a3 3 0 0 1 1.1 2.3v3.3" />
  {:else if name === "volume"}
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
  {:else if name === "volume-off"}
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="m16 9.5 5 5M21 9.5l-5 5" />
  {:else if name === "ghost"}
    <path
      d="M5 20v-9a7 7 0 0 1 14 0v9l-2.3-1.6-2.4 1.6-2.3-1.6-2.3 1.6-2.4-1.6Z" />
    <circle cx="9.5" cy="11" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="11" r="1.1" fill="currentColor" stroke="none" />
  {:else if name === "timer"}
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 1.5" />
    <path d="M9 2h6M12 2v3M18.5 6.5l1.5-1.5" />
  {:else if name === "mask"}
    <path d="M4 8c2-1.5 5-2 8-2s6 .5 8 2c0 6-3 11-8 11S4 14 4 8Z" />
    <circle cx="9" cy="10" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="15" cy="10" r="1.3" fill="currentColor" stroke="none" />
    <path d="M9.5 15c1.7 1 3.3 1 5 0" />
  {:else if name === "footprint"}
    <path
      d="M9.5 3c-2 0-3 2-3 4.5S8 12 8 15a3 3 0 0 1-1.5 5c2 1 5 .5 5.5-2 .5-2-1-4-1-7 0-3.5 1-8-1.5-8Z" />
    <circle cx="10" cy="4.2" r="1.1" fill="currentColor" stroke="none" />
  {:else if name === "shooting-star"}
    <path d="M14 3l1.6 4.4 4.4 1.6-4.4 1.6L14 15l-1.6-4.4L8 9l4.4-1.6Z" />
    <path d="M3 21 9 15M3 16l3 0M8 21l0-3" />
  {:else if name === "circle-arrow"}
    <path d="M20 12a8 8 0 1 1-3.2-6.4" />
    <path d="M20 3v4.5H15.5" />
  {:else if name === "arrow-right"}
    <path d="M4 12h16M13 5l7 7-7 7" />
  {:else if name === "pumpkin"}
    <path d="M12 3v3" />
    <path d="M4 13c0-4 3.5-7 8-7s8 3 8 7-3.5 8-8 8-8-4-8-8Z" />
    <path d="M12 6v15M8.5 7.5c-1 2-1 11 0 13M15.5 7.5c1 2 1 11 0 13" />
  {:else if name === "crown"}
    <path
      d="M5 16.8 3.5 8.7a.7.7 0 0 1 1.1-.7l3.7 2.7 3-5.3a.8.8 0 0 1 1.4 0l3 5.3L19.4 8a.7.7 0 0 1 1.1.7L19 16.8ZM5.5 20.5h13" />
  {:else if name === "key"}
    <circle cx="8" cy="16" r="4.5" />
    <path d="M11.2 12.8 20 4M16.5 7.5l3 3M13.5 10.5l2 2" />
  {:else if name === "copy"}
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h8" />
  {:else if name === "keyboard"}
    <rect x="2" y="6" width="20" height="13" rx="2" />
    <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01" />
    <rect
      x="8"
      y="13.2"
      width="8"
      height="1.8"
      rx="0.9"
      fill="currentColor"
      stroke="none" />
  {:else if name === "rss"}
    <circle cx="5.5" cy="18.5" r="1.8" fill="currentColor" stroke="none" />
    <path d="M4 11.5a8.5 8.5 0 0 1 8.5 8.5" />
    <path d="M4 5a15 15 0 0 1 15 15" />
  {:else if name === "table"}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9.5h18M3 14.5h18M9 9.5V20" />
  {:else if name === "wall"}
    <rect x="3" y="3" width="4" height="7" rx="1" />
    <rect x="10" y="3" width="4" height="7" rx="1" />
    <rect x="17" y="3" width="4" height="7" rx="1" />
    <rect x="3" y="14" width="4" height="7" rx="1" />
    <rect x="10" y="14" width="4" height="7" rx="1" />
    <rect x="17" y="14" width="4" height="7" rx="1" />
  {:else if name === "grid"}
    <rect x="3.5" y="3.5" width="7" height="11" rx="1.5" />
    <rect x="13.5" y="3.5" width="7" height="11" rx="1.5" />
    <path d="M4 18h6M14 18h6M4 21h3.5M14 21h3.5" />
  {:else if name === "circle-check"}
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.3 2.7 2.7L16 9.6" />
  {:else if name === "pause"}
    <path d="M8.5 5v14M15.5 5v14" />
  {:else if name === "rows"}
    <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />
  {:else if name === "sliders"}
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  {:else if name === "at"}
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
  {:else if name === "heart"}
    <path
      d="M12 20.5 4.7 13.2a5 5 0 0 1 7.05-7.08l.25.25.25-.25a5 5 0 0 1 7.05 7.08Z" />
  {:else if name === "thumbs-up"}
    <path
      d="M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z" />
  {:else if name === "user-plus"}
    <circle cx="9.2" cy="8" r="3.7" />
    <path d="M3 20c.5-3.5 2.9-5.5 6.2-5.5s5.7 2 6.2 5.5" />
    <path d="M18.5 8v6M15.5 11h6" />
  {:else if name === "user-check"}
    <circle cx="9.2" cy="8" r="3.7" />
    <path d="M3 20c.5-3.5 2.9-5.5 6.2-5.5s5.7 2 6.2 5.5" />
    <path d="m15.5 11 2.2 2.2 4-4.2" />
  {:else if name === "list-plus"}
    <path d="M11 12H3M16 6H3M16 18H3M18 9v6M21 12h-6" />
  {:else if name === "clapperboard"}
    <rect x="3" y="9.5" width="18" height="11.5" rx="3" />
    <path
      d="M3.5 9.5 3 7.7a2 2 0 0 1 1.4-2.4L16.5 2.9a2 2 0 0 1 2.4 1.4l.3 1.2L3.5 9.5M8.2 4.7l2.5 3M13.2 3.6l2.5 2.9" />
  {:else if name === "ticket"}
    <path
      d="M3 8a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 8v1.5a2.5 2.5 0 0 0 0 5V16a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16v-1.5a2.5 2.5 0 0 0 0-5ZM14 9.5v.01M14 12v.01M14 14.5v.01" />
  {:else if name === "check-check"}
    <path d="M18 6 7 17l-5-5" />
    <path d="m22 10-7.5 7.5L13 16" />
  {/if}
</svg>
