<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import StatsClassic from "./components/StatsClassic.svelte";
  import StatsView from "./components/StatsView.svelte";
</script>

{#if isUiV2()}
  <StatsView />
{:else}
  <StatsClassic />
{/if}
