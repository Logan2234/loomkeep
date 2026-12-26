<script lang="ts">
  import { createSessionTimer } from "#lib/sessions/session-timer.svelte.js";

  let {
    entryId,
    onFinish,
  }: { entryId: string; onFinish: (seconds: number) => void } = $props();

  createSessionTimer(() => ({ domain: "BOOKS", entryId, onFinish }));
</script>
