<script lang="ts">
  // One line of "Œuvres partagées": the work, who shared it and when, and
  // whether the viewer tracks it.
  import { invalidate } from "#lib/api/invalidations.js";
  import type { ConversationWorkDto } from "#lib/api/generated/contracts.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { addWorkToLibrary, workDomain } from "#lib/chat/work-library.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import { PILE } from "#lib/chat/commands.js";
  import type { PickDomain } from "@loomkeep/shared/contracts";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { formatDate } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { workKindLabel } from "./conversation-presentation";

  let { work, peerName }: { work: ConversationWorkDto; peerName: string } =
    $props();

  const domain = $derived(workDomain(work.kind));
  // A domain the viewer turned off has no page to open, nor a work deleted
  // from the instance since it was shared.
  const available = $derived(!work.removed && isDomainEnabled(domain));

  const v2 = isUiV2();
  const start = $derived(PILE[domain as PickDomain]());
  const sharedOn = $derived(
    formatDate(work.sharedAt, { day: "numeric", month: "long" }),
  );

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

{#snippet line()}
  <span class="w-9.5 shrink-0 overflow-hidden rounded-[5px]">
    <Poster src={work.imageUrl} title={work.title} alt="" caption={false} />
  </span>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="truncate font-semibold">{work.title}</span>
    <span
      class="text-accent text-micro font-mono font-bold tracking-wider uppercase">
      {workKindLabel(work.kind)}{work.year ? ` · ${work.year}` : ""}
    </span>
  </span>
{/snippet}

{#if v2}
  <li class="flex min-h-18.5 items-center gap-3.5 py-2">
    <span class="w-10 shrink-0 overflow-hidden rounded-[7px]">
      <Poster
        src={work.imageUrl}
        title={work.title}
        alt=""
        caption={false}
        square={hasSquareCovers(domain)} />
    </span>
    <span class="min-w-0 flex-1 leading-snug">
      {#if available}
        <a
          href={work.href}
          class="block truncate font-semibold hover:underline"
          onclick={() => chat.close()}>
          {work.title}
        </a>
      {:else}
        <span class="block truncate font-semibold">{work.title}</span>
      {/if}
      <span class="text-soft block text-sm">
        {work.year
          ? `${workKindLabel(work.kind)}, ${work.year}`
          : workKindLabel(work.kind)}
      </span>
      <span class="text-dim block text-sm">
        {work.mine
          ? m.chat_shared_by_me({ date: sharedOn })
          : m.chat_shared_by({ name: peerName, date: sharedOn })}
      </span>
    </span>
    {#if work.removed}
      <span class="text-dim shrink-0 text-sm">{m.chat_work_removed()}</span>
    {:else if !available}
      <DomainOffMark {domain} />
    {:else if tracked}
      <span
        class="text-success shrink-0"
        role="img"
        aria-label={m.chat_work_in_library()}
        title={m.chat_work_in_library()}>
        <Icon name="check" class="h-5 w-5" />
      </span>
    {:else}
      <button
        type="button"
        class="btn btn-ghost btn-sm shrink-0"
        aria-label="{start}, {work.title}"
        disabled={addMut.loading}
        onclick={() => addMut.mutate()}>
        <Icon name="plus" class="h-3.5 w-3.5" />
        {start}
      </button>
    {/if}
  </li>
{:else}
  <li
    class="border-surface-2 flex items-center gap-2 border-b py-1.5 last:border-b-0">
    {#if available}
      <a
        href={work.href}
        class="hover:bg-surface-2 text-fg -mx-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 py-1 no-underline transition-colors duration-150"
        onclick={() => chat.close()}>
        {@render line()}
      </a>
    {:else}
      <span class="flex min-w-0 flex-1 items-center gap-3 py-1 opacity-70">
        {@render line()}
      </span>
    {/if}

    <span class="text-dim text-micro shrink-0 font-mono tabular-nums">
      {work.mine ? m.common_you() : peerName} · {formatDate(work.sharedAt, {
        day: "2-digit",
        month: "2-digit",
      })}
    </span>

    {#if work.removed}
      <span class="text-dim text-micro shrink-0 font-mono">
        {m.chat_work_removed()}
      </span>
    {:else if !available}
      <DomainOffMark {domain} />
    {:else if tracked}
      <span
        class="bg-accent text-accent-fg grid h-7 w-7 shrink-0 place-items-center rounded-full"
        role="img"
        aria-label={m.chat_work_in_library()}
        title={m.chat_work_in_library()}>
        <Icon name="check" class="h-3.5 w-3.5" />
      </span>
    {:else}
      <button
        type="button"
        class="border-border text-dim hover:border-accent hover:text-accent grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors duration-150"
        aria-label={m.chat_work_add({ title: work.title })}
        title={m.chat_work_add({ title: work.title })}
        disabled={addMut.loading}
        onclick={() => addMut.mutate()}>
        <Icon name="plus" class="h-3.5 w-3.5" />
      </button>
    {/if}
  </li>
{/if}
