<script lang="ts">
  // Keeps the pages of a domain out of reach, not just hidden from the nav,
  // when the viewer turned it off or the instance doesn't offer it.
  import { goto } from "$app/navigation";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import type { Domain } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";

  let { domain, children }: { domain: Domain; children: Snippet } = $props();

  $effect(() => {
    if (bootstrap.ready && !isDomainEnabled(domain)) void goto("/app");
  });
</script>

{@render children()}
