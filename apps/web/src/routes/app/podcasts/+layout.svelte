<script lang="ts">
  import DomainGate from "#lib/work/DomainGate.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

<DomainGate domain="PODCASTS">{@render children()}</DomainGate>
