<script lang="ts">
  import type { WatchProviderDto } from "#lib/api/generated/contracts.js";
  import SettingsSection from "../components/SettingsSection.svelte";
  import SubscriptionsBilan from "#lib/ee/subscriptions/SubscriptionsBilan.svelte";

  import { page } from "$app/state";
  import { getWatchProviderCatalog, updateMe } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { flipChildren } from "#lib/actions/flip-children.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatRegion, compareText } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { createListenServiceToggle } from "#lib/music/listen-service-toggle.svelte.js";
  import { createWatchProviderToggle } from "#lib/media/watch-provider-toggle.svelte.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import ServiceMark from "#lib/work/ServiceMark.svelte";
  import { SERVICE_BRANDS } from "#lib/work/service-brands.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { Domain } from "@loomkeep/shared/enums";
  import { LISTEN_SERVICES } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { backOut } from "svelte/easing";
  import { scale, slide } from "svelte/transition";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";

  const reduced = prefersReducedMotion();

  // Enough to hold the services most people have, one tap away.
  const FEATURED_COUNT = 20;

  // The page shows from either domain; each half follows its own.
  const videoOn = $derived(isDomainEnabled(Domain.MEDIA));
  const musicOn = $derived(isDomainEnabled(Domain.MUSIC));

  const picked = $derived(auth.user?.watchRegion ?? null);
  const catalogQuery = createApiQuery(() => ({
    key: keys.catalog.watchProviders(picked),
    fetch: () => getWatchProviderCatalog(picked ?? undefined),
    enabled: videoOn,
  }));
  const catalog = $derived(catalogQuery.data);

  const regionOptions = $derived(
    (catalog?.regions ?? [])
      .map((code) => ({ code, name: formatRegion(code) }))
      .sort((a, b) => compareText(a.name, b.name)),
  );
  const regionChoices = $derived([
    {
      value: "",
      label:
        picked === null && catalog
          ? m.settings_streaming_region_auto({
              region: formatRegion(catalog.region),
            })
          : m.settings_streaming_region_auto_plain(),
    },
    ...regionOptions.map((option) => ({
      value: option.code,
      label: option.name,
    })),
  ]);

  const regionMut = createApiMutation(() => ({
    mutate: (watchRegion: string | null) => updateMe({ watchRegion }),
    invalidates: invalidate.streamingServices(),
  }));

  const picker = createWatchProviderToggle();
  const listenPicker = createListenServiceToggle();
  const myListen = $derived(new Set(auth.user?.listenServices ?? []));
  const mine = $derived(new Set(auth.user?.watchProviderIds ?? []));

  // The featured grid also keeps the user's own picks from further down the
  // list, so every service they have stays in sight.
  const featured = $derived(
    (catalog?.providers ?? []).filter(
      (p, index) => index < FEATURED_COUNT || mine.has(p.id),
    ),
  );
  const rest = $derived(
    (catalog?.providers ?? []).filter(
      (p, index) => index >= FEATURED_COUNT && !mine.has(p.id),
    ),
  );

  let showMore = $state(false);
  let search = $state("");
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const matchingRest = $derived(
    search.trim()
      ? rest.filter((p) => normalize(p.name).includes(normalize(search.trim())))
      : rest,
  );

  // A service one doesn't have is switched off, until it is pointed at.
  const logoTone = (isMine: boolean) =>
    isMine
      ? "transition-[filter] duration-160"
      : "brightness-85 saturate-35 transition-[filter] duration-160 group-hover:filter-none";

  function countLabel(count: number): string {
    if (count === 0) return m.settings_streaming_count_none();
    return count > 1
      ? m.settings_streaming_count_many({ count })
      : m.settings_streaming_count_one();
  }
</script>

{#snippet tick(shown: boolean)}
  {#if shown}
    <span
      class="bg-btn text-btn-fg ring-bg absolute -right-1.5 -bottom-1.5 grid h-6.5 w-6.5 place-items-center rounded-full ring-3"
      in:scale={{ start: 0.6, duration: reduced ? 0 : 200, easing: backOut }}>
      <Icon name="check" class="h-3.5 w-3.5" />
    </span>
  {/if}
{/snippet}

{#snippet tile(provider: WatchProviderDto)}
  {@const isMine = mine.has(provider.id)}
  <button
    type="button"
    aria-pressed={isMine}
    class="group hover:text-fg relative grid content-start justify-items-center gap-2.5 rounded-2xl border border-transparent bg-transparent px-1 py-2 text-center text-sm leading-tight transition-[color,scale] active:scale-[0.96] {isMine
      ? 'text-fg font-semibold'
      : 'text-soft'}"
    onclick={() => picker.toggle(provider.id)}>
    <span
      class="bg-surface-2 relative block h-16 w-16 overflow-visible rounded-[17px] transition-[scale] duration-240 ease-(--ease-pop) group-hover:scale-108">
      {#if provider.logoUrl}
        <img
          src={provider.logoUrl}
          alt=""
          loading="lazy"
          class="h-full w-full rounded-[17px] object-cover {logoTone(isMine)}"
          decoding="async" />
      {/if}
      {@render tick(isMine)}
    </span>
    <span class="w-full truncate whitespace-normal">{provider.name}</span>
  </button>
{/snippet}

<SettingsSection slug="streaming">
  <div class="space-y-10">
    {#if videoOn}
      <SubscriptionsBilan />

      <section
        id="streaming-region"
        use:flashAnchor={{ anchor: "streaming-region", hash: page.url.hash }}
        class="setting-block setting-panel flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-semibold">{m.settings_streaming_region_label()}</p>
          <p class="text-soft mt-0 max-w-xl text-sm">
            {m.settings_streaming_region_body()}
          </p>
        </div>
        <Combobox
          label={m.settings_streaming_region_label()}
          options={regionChoices}
          values={[picked ?? ""]}
          searchable
          disabled={!catalog || regionMut.loading}
          onChange={([code]) => regionMut.mutate(code || null)} />
        {#if regionMut.error}
          <p class="text-danger w-full text-sm">{regionMut.error}</p>
        {/if}
      </section>

      <section
        id="streaming-services"
        use:flashAnchor={{ anchor: "streaming-services", hash: page.url.hash }}
        class="setting-block">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="setting-title">{m.settings_streaming_title()}</h2>
          <span class="timecode text-xs">{countLabel(mine.size)}</span>
        </div>
        <p class="text-dim mt-1 max-w-xl text-sm">
          {m.settings_streaming_services_body()}
        </p>

        {#if catalogQuery.error}
          <p class="text-danger mt-4 text-sm">{catalogQuery.error}</p>
        {:else if !catalog}
          <div role="status" aria-busy="true">
            <span class="sr-only">{m.common_loading()}</span>
            <div
              aria-hidden="true"
              class="setting-panel mt-3 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 gap-x-1 gap-y-3 p-3">
              {#each { length: FEATURED_COUNT } as _, i (i)}
                <div class="grid justify-items-center gap-2.5 px-1 py-2">
                  <div class="skeleton h-16 w-16 rounded-[17px]"></div>
                  <div class="skeleton h-3.5 w-3/5 rounded"></div>
                </div>
              {/each}
            </div>
          </div>
        {:else}
          <div
            class="setting-panel mt-3 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 gap-x-1 gap-y-3 p-3">
            {#each featured as provider (provider.id)}
              <div
                class="grid"
                animate:flip={{ duration: reduced ? 0 : 220 }}
                in:scale={{
                  start: 0.6,
                  duration: reduced ? 0 : 260,
                  easing: backOut,
                }}>
                {@render tile(provider)}
              </div>
            {/each}
          </div>

          {#if rest.length > 0}
            <div class="border-border mt-4 border-t pt-3">
              <button
                type="button"
                class="text-accent inline-flex items-center gap-1 text-sm font-semibold"
                aria-expanded={showMore}
                onclick={() => (showMore = !showMore)}>
                <Icon
                  name="chevron-right"
                  class="h-4 w-4 transition-transform {showMore
                    ? 'rotate-90'
                    : ''}" />
                {m.settings_streaming_more({ count: rest.length })}
              </button>
              {#if showMore}
                <div transition:slide={{ duration: reduced ? 0 : 220 }}>
                  <input
                    type="search"
                    class="input mt-3 w-full"
                    enterkeyhint="search"
                    placeholder={m.settings_streaming_search_placeholder()}
                    aria-label={m.settings_streaming_search_placeholder()}
                    bind:value={search} />
                  <div
                    class="relative mt-3 grid max-h-80 grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 gap-x-1 gap-y-3 overflow-y-auto p-0.5"
                    use:flipChildren={{ duration: reduced ? 0 : 220 }}>
                    {#each matchingRest as provider (provider.id)}
                      {@render tile(provider)}
                    {/each}
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        {/if}

        {#if picker.error}
          <p class="text-danger mt-3 text-sm">{picker.error}</p>
        {/if}

        <p class="timecode text-dim text-micro mt-4">
          {m.media_watch_attribution({
            region: formatRegion(catalog?.region ?? picked ?? "US"),
          })}
        </p>
      </section>
    {/if}

    {#if musicOn}
      <section
        id="streaming-music"
        use:flashAnchor={{ anchor: "streaming-music", hash: page.url.hash }}
        class="setting-block">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="setting-title">
            {m.settings_streaming_music_title()}
            {#if isFeatureNew("listen-links")}<NewBadge />{/if}
          </p>
          <span class="timecode text-xs">{countLabel(myListen.size)}</span>
        </div>
        <p class="text-dim mt-1 max-w-xl text-sm">
          {m.settings_streaming_music_body()}
        </p>
        <div
          class="setting-panel mt-3 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 gap-x-1 gap-y-3 p-3">
          {#each LISTEN_SERVICES as service (service)}
            {@const brand = SERVICE_BRANDS[service]}
            {@const isMine = myListen.has(service)}
            <button
              type="button"
              aria-pressed={isMine}
              class="group hover:text-fg grid content-start justify-items-center gap-2.5 rounded-2xl border border-transparent bg-transparent px-1 py-2 text-center text-sm leading-tight transition-[color,scale] active:scale-[0.96] {isMine
                ? 'text-fg font-semibold'
                : 'text-soft'}"
              onclick={() => listenPicker.toggle(service)}>
              <span
                class="bg-surface-2 text-fg relative grid h-16 w-16 place-items-center rounded-[17px] transition-[scale] duration-240 ease-(--ease-pop) group-hover:scale-108">
                <ServiceMark
                  {service}
                  class="h-9 w-9 text-xl {logoTone(isMine)}" />
                {@render tick(isMine)}
              </span>
              <span class="w-full truncate whitespace-normal">
                {brand.name}
              </span>
            </button>
          {/each}
        </div>
        {#if listenPicker.error}
          <p class="text-danger mt-3 text-sm">{listenPicker.error}</p>
        {/if}
      </section>
    {/if}
  </div>
</SettingsSection>
