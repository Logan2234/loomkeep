<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { StarterDomain } from "@loomkeep/shared/catalog";

  let { domain }: { domain?: StarterDomain } = $props();
</script>

<a
  href={domain ? `/app/starter?domain=${domain}` : "/app/starter"}
  class="card hover:bg-surface-2 flex max-w-md items-center gap-3 px-4 py-3 transition-colors">
  <Icon name="sparkles" class="text-accent h-5 w-5 shrink-0" />
  <span class="min-w-0 flex-1">
    <span class="block font-semibold">{m.starter_title()}</span>
    <span class="text-dim block text-sm">{m.starter_entry_desc()}</span>
  </span>
  <Icon name="chevron-right" class="text-dim h-4 w-4 shrink-0" />
</a>
