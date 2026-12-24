<script lang="ts">
  import type {
    WatchProviderDto,
    WatchProvidersDto,
  } from "#lib/api/generated/contracts.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { createWatchProviderToggle } from "#lib/media/watch-provider-toggle.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatRegion } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { featuredOffers, offerGroups } from "./watch-offers";

  // "Where to watch" beside a V2 work: the viewer's own services first, said
  // in words; the window lists every way to see it, and which are theirs.
  let { offers, title }: { offers: WatchProvidersDto; title: string } =
    $props();

  const SHOWN = 3;
  const picker = createWatchProviderToggle();
  const mine = $derived(new Set(auth.user?.watchProviderIds ?? []));
  const groups = $derived(offerGroups(offers));
  const featured = $derived(featuredOffers(groups, mine));
  let open = $state(false);
</script>

{#snippet logo(provider: WatchProviderDto)}
  <span
    class="bg-surface-2 grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px]">
    {#if provider.logoUrl}
      <img
        src={provider.logoUrl}
        alt=""
        loading="lazy"
        decoding="async"
        class="h-full w-full object-cover" />
    {:else}
      <span class="text-dim text-xs font-bold">
        {provider.name.slice(0, 2)}
      </span>
    {/if}
  </span>
{/snippet}

<SideBlock title={m.media_where_to_watch()}>
  <ul class="flex flex-col gap-3">
    {#each featured.slice(0, SHOWN) as { provider, kinds, included } (provider.id)}
      <li class="flex items-center gap-3">
        {@render logo(provider)}
        <span class="min-w-0">
          <span class="block truncate font-semibold">{provider.name}</span>
          <span class="text-dim block text-sm">
            {included && mine.has(provider.id)
              ? m.media_watch_included()
              : kinds.join(", ")}
          </span>
        </span>
      </li>
    {/each}
  </ul>
  <button
    type="button"
    class="link-accent mt-3"
    aria-haspopup="dialog"
    onclick={() => (open = true)}>
    {m.media_watch_other_options()}
  </button>
</SideBlock>

{#if open}
  <Modal
    title={m.media_watch_where_title({ title })}
    onclose={() => (open = false)}>
    <div class="flex flex-col gap-5">
      {#each groups as group (group.label)}
        <section>
          <h3 class="text-dim mb-1 text-sm font-semibold">{group.label}</h3>
          <ul>
            {#each group.list as provider (provider.id)}
              {@const isMine = mine.has(provider.id)}
              <li class="flex min-h-14 items-center gap-3.5">
                {@render logo(provider)}
                <span class="min-w-0 flex-1 truncate font-semibold">
                  {provider.name}
                </span>
                {#if group.included || isMine}
                  <button
                    type="button"
                    class="btn-text gap-1.5 text-sm {isMine
                      ? 'text-success'
                      : 'text-accent'}"
                    aria-pressed={isMine}
                    title={isMine
                      ? m.media_watch_remove_mine()
                      : m.media_watch_add_mine()}
                    onclick={() => picker.toggle(provider.id)}>
                    {#if isMine}<Icon name="check" class="h-4 w-4" />{/if}
                    {isMine ? m.media_watch_mine() : m.media_watch_have()}
                  </button>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/each}
      {#if picker.error}
        <p class="text-danger text-sm">{picker.error}</p>
      {/if}
      <p class="text-dim flex flex-wrap items-center gap-3 text-sm">
        {#if offers.link}
          <a
            href={offers.link}
            target="_blank"
            rel="noopener noreferrer"
            class="link-accent">
            {m.media_watch_offers_tmdb()}
          </a>
        {/if}
        <span class="ml-auto">
          {m.media_watch_via_justwatch({ region: formatRegion(offers.region) })}
        </span>
      </p>
    </div>
  </Modal>
{/if}
