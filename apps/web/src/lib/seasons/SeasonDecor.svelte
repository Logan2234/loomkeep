<script lang="ts">
  import { decorOn, type SeasonSlot } from "./seasons";

  // What the current season puts in one of its places; nothing out of season.
  let { slot }: { slot: SeasonSlot } = $props();

  const Decor = $derived(decorOn(slot, new Date()));
</script>

{#if Decor}<Decor />{/if}
