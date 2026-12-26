<script lang="ts">
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { getMessageWhere } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { WatchOfferKind } from "@loomkeep/shared/contracts";
  import { workKindLabel } from "./conversation-presentation";

  let { messageId, work }: { messageId: string; work: MessageWorkDto } =
    $props();

  // Read live, in the viewer's region, with the platforms members share now.
  const whereQuery = createApiQuery(() => ({
    key: keys.chat.messageWhere(messageId),
    fetch: () => getMessageWhere(messageId),
  }));
  const where = $derived(whereQuery.data);
  // Past three, the card would take over the conversation: the rest opens in
  // a sheet. Platforms members share come first, so they are the ones shown.
  const SHOWN = 3;
  const sorted = $derived(
    (where?.offers ?? []).toSorted(
      (a, b) => b.members.length - a.members.length,
    ),
  );
  const offers = $derived(sorted.slice(0, SHOWN));
  const best = $derived(sorted.findIndex((offer) => offer.members.length > 0));
  let allOpen = $state(false);
  type Offer = (typeof sorted)[number];

  /** A service every member has: two of them, in a conversation. */
  const both = $derived(sorted.find((offer) => offer.members.length > 1));

  const firstName = (name: string) => name.split(" ")[0];

  function bothHave(offer: Offer): string {
    const other = offer.members.find(({ id }) => id !== auth.user?.id);
    return m.chat_where_both({
      name: firstName(other?.displayName ?? ""),
      service: offer.provider.name,
    });
  }

  function holders(offer: Offer): string {
    if (offer.members.length > 1) return bothHave(offer);
    const [holder] = offer.members;
    if (!holder) return KIND[offer.kind]();
    return holder.id === auth.user?.id
      ? m.chat_where_you_have()
      : m.chat_where_has({ name: firstName(holder.displayName) });
  }

  const KIND: Record<WatchOfferKind, () => string> = {
    flatrate: m.ownership_subscription,
    free: m.media_free,
    ads: m.media_with_ads,
    rent: m.media_rent,
    buy: m.media_buy,
  };
</script>

{#snippet offerRow(offer: Offer, highlighted: boolean)}
  <div
    class="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl px-2 py-1.5
      {offer.members.length > 0 ? 'bg-surface-2' : ''}
      {highlighted ? 'shadow-[inset_3px_0_0_var(--accent)]' : ''}
      {offer.members.length === 0 && offer.kind === 'flatrate'
      ? 'opacity-60'
      : ''}">
    {#if offer.provider.logoUrl}
      <img
        src={offer.provider.logoUrl}
        alt=""
        class="h-7 w-7 rounded-lg object-cover"
        loading="lazy"
        decoding="async" />
    {:else}
      <span class="bg-surface-2 h-7 w-7 rounded-lg"></span>
    {/if}
    <span class="min-w-0">
      <span class="block truncate text-sm font-semibold">
        {offer.provider.name}
      </span>
      <span class="text-dim block text-xs">{KIND[offer.kind]()}</span>
    </span>
    <span class="flex gap-0.5">
      {#each offer.members as member (member.id)}
        <span class="flex" title={member.displayName}>
          <Avatar seed={member.username} url={member.avatarUrl} size={22} />
        </span>
      {/each}
    </span>
  </div>
{/snippet}

{#snippet service(offer: Offer, size: string)}
  {#if offer.provider.logoUrl}
    <img
      src={offer.provider.logoUrl}
      alt=""
      class="{size} shrink-0 rounded-xl object-cover"
      loading="lazy"
      decoding="async" />
  {:else}
    <span class="bg-surface {size} shrink-0 rounded-xl"></span>
  {/if}
{/snippet}

{#snippet offerLine(offer: Offer)}
  <div
    class="flex items-center gap-3 py-2 {offer.members.length === 0
      ? 'opacity-85'
      : ''}">
    {@render service(offer, "h-9.5 w-9.5")}
    <span class="min-w-0 flex-1">
      <b class="block truncate">{offer.provider.name}</b>
      <span class="text-soft block truncate text-sm">{holders(offer)}</span>
    </span>
    <span class="flex gap-1" aria-hidden="true">
      {#each offer.members as member (member.id)}
        <Avatar seed={member.username} url={member.avatarUrl} size={28} />
      {/each}
    </span>
  </div>
{/snippet}

{#snippet attribution()}
  {#if where?.link}
    <a
      href={where.link}
      target="_blank"
      rel="noopener noreferrer"
      class="text-dim hover:text-fg text-micro v2:font-sans self-start font-mono no-underline transition-colors duration-150">
      {m.media_watch_attribution({ region: where.region })}
    </a>
  {/if}
{/snippet}

{#if isUiV2()}
  <!-- The answer first: the service both of them have. -->
  <div class="bg-surface-2 text-fg w-84 max-w-full rounded-[20px] p-4">
    <a
      href={work.href}
      class="group mb-3 flex items-center gap-3.5 no-underline"
      onclick={() => chat.close()}>
      <span class="w-12 shrink-0 overflow-hidden rounded-lg">
        <Poster src={work.imageUrl} title={work.title} alt="" caption={false} />
      </span>
      <span class="min-w-0">
        <b
          class="font-display group-hover:text-accent line-clamp-2 text-lg leading-5.5 font-extrabold transition-colors duration-150">
          {work.title}
        </b>
        <span class="text-soft text-sm">
          {work.year
            ? `${workKindLabel(work.kind)}, ${work.year}`
            : workKindLabel(work.kind)}
        </span>
      </span>
    </a>
    {#if where}
      {#if where.offers.length === 0}
        <p class="text-soft text-[0.9375rem]">{m.chat_where_none()}</p>
      {/if}
      {#if both}
        <div
          class="mb-1 flex items-center gap-3 rounded-[15px] bg-[color-mix(in_srgb,var(--btn)_17%,var(--surface))] px-3.5 py-3">
          {@render service(both, "h-11 w-11")}
          <span class="min-w-0">
            <b class="block leading-tight">
              {bothHave(both)}
            </b>
            <span class="text-soft text-sm">
              {both.kind === "flatrate"
                ? m.chat_where_included()
                : KIND[both.kind]()}
            </span>
          </span>
        </div>
      {/if}
      {#each offers.filter((offer) => offer !== both) as offer (`${offer.kind}:${offer.provider.id}`)}
        {@render offerLine(offer)}
      {/each}
      {#if sorted.length > SHOWN}
        <button
          type="button"
          class="link-accent mt-1.5 text-[0.9375rem]"
          onclick={() => (allOpen = true)}>
          {m.media_watch_offers_link()} ({sorted.length})
        </button>
      {:else}
        <div class="mt-1">{@render attribution()}</div>
      {/if}
    {:else}
      <div class="skeleton h-17 rounded-[15px]"></div>
      <div class="skeleton mt-2 h-10 rounded-xl"></div>
    {/if}
  </div>
{:else}
  <!-- The platforms with the work, and on each the faces of who has it. -->
  <div
    class="border-border bg-surface text-fg flex w-80 max-w-full flex-col gap-2 rounded-2xl border p-3">
    <a
      href={work.href}
      class="text-fg hover:text-accent flex items-center gap-2.5 no-underline transition-colors duration-150"
      onclick={() => chat.close()}>
      <span class="w-10 shrink-0 overflow-hidden rounded-md">
        <Poster src={work.imageUrl} title={work.title} alt="" caption={false} />
      </span>
      <span class="min-w-0">
        <span class="font-display block truncate leading-tight font-extrabold">
          {work.title}
        </span>
        <span class="text-dim text-xs">
          {workKindLabel(work.kind)}{work.year ? ` · ${work.year}` : ""}
        </span>
      </span>
    </a>

    {#if where}
      {#if where.offers.length === 0}
        <p class="text-dim text-sm">{m.chat_where_none()}</p>
      {/if}
      {#each offers as offer, i (`${offer.kind}:${offer.provider.id}`)}
        {@render offerRow(offer, i === best)}
      {/each}
      {#if sorted.length > SHOWN}
        <button
          type="button"
          class="text-accent relative self-start text-xs font-semibold transition-opacity after:absolute after:-inset-3 hover:underline active:opacity-70"
          onclick={() => (allOpen = true)}>
          {m.media_watch_offers_link()} ({sorted.length})
        </button>
      {:else}
        {@render attribution()}
      {/if}
    {:else}
      <div class="bg-surface-2 h-10 animate-pulse rounded-xl"></div>
      <div class="bg-surface-2 h-10 animate-pulse rounded-xl"></div>
    {/if}
  </div>
{/if}

{#if allOpen}
  <Modal title={work.title} halfOpen onclose={() => (allOpen = false)}>
    <div class="flex flex-col gap-2">
      {#each sorted as offer, i (`${offer.kind}:${offer.provider.id}`)}
        {#if isUiV2()}
          {@render offerLine(offer)}
        {:else}
          {@render offerRow(offer, i === best)}
        {/if}
      {/each}
      {@render attribution()}
    </div>
  </Modal>
{/if}
