<script lang="ts">
  import { statusText, type WorkStatus } from "./work-status";

  // "Watched · 2021": the viewer's status in its colour, then the rest.
  let { status, text }: { status: WorkStatus | null; text: string } = $props();

  const word = $derived(status && statusText(status));
</script>

{#if word}<span class={word.tone}>{word.label}</span>{/if}{word && text
  ? ` · ${text}`
  : text}
