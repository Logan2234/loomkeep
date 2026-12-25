<script lang="ts">
  import { browser } from "$app/env";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { readStorage, writeStorage } from "#lib/ui/local-storage.js";
  import type { Snippet } from "svelte";
  import EarlyAccessBadge from "./EarlyAccessBadge.svelte";

  // A domain's "early access" notice: says once what is missing, then stays
  // out of the way once closed (per device).
  let {
    storageKey,
    class: cls = "",
    children,
  }: { storageKey: string; class?: string; children: Snippet } = $props();

  // Hidden until the browser has been asked, so a closed banner never
  // flashes back in on load. The key is fixed for a banner's lifetime.
  // svelte-ignore state_referenced_locally
  let dismissed = $state(browser ? readStorage(storageKey) !== null : true);

  function dismiss() {
    dismissed = true;
    writeStorage(storageKey, "1");
  }
</script>

{#if !dismissed}
  <Banner variant="neutral" class={cls}>
    <div class="flex items-start gap-3">
      <p class="min-w-0 flex-1">
        <EarlyAccessBadge class="v2:hidden mr-1.5" />
        {@render children()}
      </p>
      <button
        type="button"
        class="btn-icon -my-1 -mr-1.5 shrink-0"
        aria-label={m.common_close()}
        onclick={dismiss}>
        <Icon name="x" class="h-4 w-4" />
      </button>
    </div>
  </Banner>
{/if}
