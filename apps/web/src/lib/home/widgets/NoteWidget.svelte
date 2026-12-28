<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import NotePaper from "./NotePaper.svelte";

  let { widget }: { widget: HomeWidgetBody } = $props();
</script>

<NotePaper {widget} />
