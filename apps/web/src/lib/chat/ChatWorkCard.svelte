<script lang="ts">
  import { invalidate } from "#lib/api/invalidations.js";
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { addWorkToLibrary, workDomain } from "#lib/chat/work-library.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatRating } from "#lib/ui/format.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { PickDomain } from "@loomkeep/shared/contracts";
  import { PILE } from "./commands";
  import { workKindLabel } from "./conversation-presentation";

  let {
    work,
    from,
  }: {
    work: MessageWorkDto;
    /** Sent with `/reco`, on its own: who recommends it. The V2 only. */
    from?: { mine: boolean; name: string };
  } = $props();

  const v2 = isUiV2();

  const domain = $derived(workDomain(work.kind));
  const start = $derived(PILE[domain as PickDomain]());
  // A domain the viewer turned off has no page to open, nor a work deleted
  // from the instance since the card was sent.
  const available = $derived(!work.removed && isDomainEnabled(domain));

  // The card is a snapshot: once added here, it says so without a refetch.
  let added = $state(false);
  const tracked = $derived(work.inLibrary || added);
  const addMut = createApiMutation(() => ({
    mutate: () => addWorkToLibrary(work),
    onSuccess: () => (added = true),
    invalidates: invalidate.library(),
    successToast: m.chat_work_added({ title: work.title }),
    errorToast: true,
  }));
</script>

{#snippet ticket()}
  <span class="w-[52px] shrink-0 overflow-hidden rounded-md">
    <Poster src={work.imageUrl} title={work.title} alt="" caption={false} />
  </span>
  <span
    class="border-border absolute top-1.5 bottom-1.5 left-[68px] border-l border-dashed"
    aria-hidden="true"></span>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5 pr-7 pl-1.5">
    <span
      class="text-accent text-micro font-mono font-bold tracking-wider uppercase">
      {workKindLabel(work.kind)}{work.year ? ` · ${work.year}` : ""}
    </span>
    <span
      class="font-display line-clamp-2 text-[0.95rem] leading-tight font-extrabold">
      {work.title}
    </span>
    {#if available}
      <span
        class="text-accent mt-auto flex items-center gap-1 pt-1 text-xs font-semibold">
        {m.chat_work_open()}
        <Icon name="arrow-right" class="h-3.5 w-3.5" />
      </span>
    {:else if work.removed}
      <span class="text-dim mt-auto pt-1 text-xs">
        {m.chat_work_removed()}
      </span>
    {/if}
  </span>
{/snippet}

{#snippet body()}
  <span class="w-15.5 shrink-0 overflow-hidden rounded-[7px]">
    <Poster
      src={work.imageUrl}
      title={work.title}
      alt=""
      caption={false}
      square={hasSquareCovers(domain)} />
  </span>
  <span class="min-w-0 flex-1 leading-snug">
    {#if available}
      <!-- Stretched over the card, under its button. -->
      <a
        href={work.href}
        class="line-clamp-2 font-bold no-underline after:absolute after:inset-0"
        onclick={() => chat.close()}>
        {work.title}
      </a>
    {:else}
      <span class="line-clamp-2 font-bold">{work.title}</span>
    {/if}
    <span class="text-dim block text-sm">
      {work.year
        ? `${workKindLabel(work.kind)}, ${work.year}`
        : workKindLabel(work.kind)}
    </span>
    {#if work.removed}
      <span class="text-dim block text-sm">{m.chat_work_removed()}</span>
    {:else if available && tracked}
      <span class="text-dim mt-1.5 flex items-center gap-1.5 text-sm">
        <Icon name="check" class="text-success h-4 w-4" />
        {m.chat_work_in_library()}
      </span>
    {:else if available}
      <button
        type="button"
        class="link-accent relative z-10 mt-1.5 flex items-center gap-1.5 text-sm"
        aria-label="{start}, {work.title}"
        disabled={addMut.loading}
        onclick={() => addMut.mutate()}>
        <Icon name="plus" class="h-4 w-4" />
        {start}
      </button>
    {/if}
  </span>
{/snippet}

<!-- Recommended: who by, what it is, what they rated it, and one button. -->
{#snippet recommended(sender: { mine: boolean; name: string })}
  <div
    class="group bg-surface-2 text-fg relative isolate w-84 max-w-full rounded-[20px] p-4 {available
      ? ''
      : 'opacity-80'}">
    <div class="flex gap-4">
      <span class="w-23 shrink-0">
        <CoverFrame src={work.imageUrl} glow={false} class="rounded-[10px]">
          <Poster
            src={work.imageUrl}
            title={work.title}
            alt=""
            caption={false}
            square={hasSquareCovers(domain)} />
        </CoverFrame>
      </span>
      <span class="min-w-0 flex-1 pt-0.5">
        <span class="text-soft block text-sm">
          {sender.mine
            ? m.chat_reco_mine()
            : m.chat_reco_from({ name: sender.name })}
        </span>
        <span
          class="font-display mt-0.5 line-clamp-3 text-xl leading-6 font-extrabold">
          {#if available}
            <a
              href={work.href}
              class="no-underline after:absolute after:inset-0"
              onclick={() => chat.close()}>
              {work.title}
            </a>
          {:else}
            {work.title}
          {/if}
        </span>
        <span class="text-soft mt-0.5 block text-sm">
          {work.year
            ? `${workKindLabel(work.kind)}, ${work.year}`
            : workKindLabel(work.kind)}
        </span>
        {#if typeof work.senderRating === "number"}
          <span class="mt-2 flex items-baseline gap-1.5">
            <b
              class="font-display text-accent text-2xl leading-7 font-extrabold">
              {formatRating(work.senderRating)}
            </b>
            <span class="text-soft text-sm">
              {sender.mine
                ? m.chat_reco_rating_mine()
                : m.chat_reco_rating_theirs()}
            </span>
          </span>
        {/if}
      </span>
    </div>
    {#if work.removed}
      <p class="text-dim mt-3 text-sm">{m.chat_work_removed()}</p>
    {:else if available && tracked}
      <p
        class="text-soft mt-3.5 flex h-11 items-center justify-center gap-2 text-[0.9375rem]">
        <Icon name="check" class="text-success h-4.5 w-4.5" />
        {m.chat_work_in_library()}
      </p>
    {:else if available}
      <button
        type="button"
        class="btn btn-primary relative z-10 mt-3.5 w-full"
        disabled={addMut.loading}
        onclick={() => addMut.mutate()}>
        {m.chat_reco_add({ pile: start.toLowerCase() })}
      </button>
    {:else}
      <DomainOffMark {domain} class="absolute top-1 right-1" />
    {/if}
  </div>
{/snippet}

<!-- A ticket stub: the poster, a perforation, then what it is. -->
{#if v2 && from}
  {@render recommended(from)}
{:else if v2}
  <div
    class="bg-surface-2 text-fg relative flex w-80 max-w-full items-center gap-3.5 rounded-2xl p-3 transition-[filter] duration-150 {available
      ? 'hover:brightness-110'
      : 'opacity-80'}">
    {@render body()}
    {#if !available && !work.removed}
      <DomainOffMark {domain} class="absolute top-1 right-1" />
    {/if}
  </div>
{:else if available}
  <div class="relative w-64 max-w-full">
    <a
      href={work.href}
      class="border-border bg-surface text-fg hover:border-accent relative flex items-stretch gap-3 rounded-xl border p-2 no-underline transition-[border-color,transform] duration-150 hover:-translate-y-px motion-reduce:transition-none"
      onclick={() => chat.close()}>
      {@render ticket()}
    </a>
    <!-- Beside the link, not in it: a button can't sit inside an <a>. -->
    {#if tracked}
      <span
        class="bg-surface-2 text-accent absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full"
        role="img"
        aria-label={m.chat_work_in_library()}
        title={m.chat_work_in_library()}>
        <Icon name="check" class="h-3.5 w-3.5" />
      </span>
    {:else}
      <button
        type="button"
        class="border-border bg-surface text-dim hover:border-accent hover:text-accent absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full border transition-colors duration-150"
        aria-label={m.chat_work_add({ title: work.title })}
        title={m.chat_work_add({ title: work.title })}
        disabled={addMut.loading}
        onclick={() => addMut.mutate()}>
        <Icon name="plus" class="h-3.5 w-3.5" />
      </button>
    {/if}
  </div>
{:else}
  <div
    class="border-border bg-surface text-fg relative flex w-64 max-w-full items-stretch gap-3 rounded-xl border p-2 opacity-80">
    {@render ticket()}
    {#if !work.removed}
      <DomainOffMark {domain} class="absolute top-1 right-1" />
    {/if}
  </div>
{/if}
