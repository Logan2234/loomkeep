<script lang="ts">
  let { class: cls = "" }: { class?: string } = $props();
</script>

<!-- The mark without its tile (static/favicon.svg), as the Android launch
     screen draws it. -->
<svg viewBox="0 0 100 100" class="{cls} v2:hidden" aria-hidden="true">
  <g stroke-width="14" stroke-linecap="round">
    <line x1="16" y1="12" x2="16" y2="88" stroke="#d6a02a" />
    <line x1="36" y1="12" x2="36" y2="88" stroke="#1f9dae" />
    <line x1="56" y1="12" x2="56" y2="88" stroke="#d866a0" />
    <line x1="76" y1="12" x2="76" y2="88" stroke="#6e97e0" />
    <line x1="8" y1="30" x2="92" y2="30" stroke="#f5b841" />
    <line x1="36" y1="23" x2="36" y2="37" stroke="#1f9dae" />
    <line x1="76" y1="23" x2="76" y2="37" stroke="#6e97e0" />
  </g>
</svg>

<!-- V2: a poster beside a cover. -->
<svg viewBox="0 0 32 32" class="{cls} v2:block hidden" aria-hidden="true">
  <rect x="4" y="2" width="13" height="28" rx="3" fill="#f5b841" />
  <rect x="19.5" y="20" width="9" height="10" rx="2.5" fill="currentColor" />
</svg>
