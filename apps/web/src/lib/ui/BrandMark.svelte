<script lang="ts">
  let { class: cls = "" }: { class?: string } = $props();
</script>

<!-- A poster beside a cover. -->
<svg viewBox="0 0 32 32" class="{cls} block" aria-hidden="true">
  <rect x="4" y="2" width="13" height="28" rx="3" fill="#f5b841" />
  <rect x="19.5" y="20" width="9" height="10" rx="2.5" fill="currentColor" />
</svg>
