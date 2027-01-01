<script lang="ts">
  import { getDiscover } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatRegion } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { readStorage, writeStorage } from "#lib/ui/local-storage.js";
  import StarterLink from "#lib/starter/StarterLink.svelte";
  import DiscoverShelf from "./DiscoverShelf.svelte";
  import { createMediaQuickAdd } from "./media-quick-add.svelte.js";
  import type { StarterDomain } from "@loomkeep/shared/catalog";

  let { starterDomain }: { starterDomain?: StarterDomain } = $props();

  // The host shows this only while the video domain is on: the API answers
  // 403 otherwise.
  const discoverQuery = createApiQuery(() => ({
    key: keys.catalog.discover(),
    fetch: getDiscover,
  }));
  const discover = $derived(discoverQuery.data);
  const quickAdd = createMediaQuickAdd();

  let inviteDismissed = $state(
    readStorage(STORAGE_KEYS.discoverInviteDismissed) !== null,
  );

  function dismissInvite() {
    inviteDismissed = true;
    writeStorage(STORAGE_KEYS.discoverInviteDismissed, "1");
  }
</script>

{#if discover}
  <div class="flex flex-col gap-8">
    {#if !discover.hasServices && !inviteDismissed}
      <section
        class="card relative flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-5 pr-10">
        <button
          type="button"
          class="text-dim hover:text-fg absolute top-2 right-2 rounded p-1 transition-colors"
          aria-label={m.common_close()}
          onclick={dismissInvite}>
          <Icon name="x" class="h-4 w-4" />
        </button>
        <div class="min-w-0">
          <h2 class="font-display text-lg font-bold">
            {m.search_discover_invite_title()}
          </h2>
          <p class="text-dim mt-0.5 max-w-xl text-sm">
            {m.search_discover_invite_body()}
          </p>
        </div>
        <a
          href="/app/settings/streaming#streaming-services"
          class="btn btn-primary">
          {m.search_discover_invite_action()}
        </a>
      </section>
    {/if}

    {#each discover.shelves as shelf (shelf)}
      <DiscoverShelf {shelf} region={discover.region} {quickAdd} />
    {/each}

    <p class="timecode text-dim text-micro">
      {m.media_watch_attribution({ region: formatRegion(discover.region) })}
    </p>
  </div>
{/if}

<!-- Held back while the shelves load, or they would push it down. -->
{#if !discoverQuery.loading}
  <div class={discover ? "mt-8" : ""}>
    <StarterLink domain={starterDomain} />
  </div>
{/if}
