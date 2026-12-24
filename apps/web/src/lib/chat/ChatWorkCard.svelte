<script lang="ts">
  import { invalidate } from "#lib/api/invalidations.js";
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { addWorkToLibrary, workDomain } from "#lib/chat/work-library.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import { workKindLabel } from "./conversation-presentation";

  let { work }: { work: MessageWorkDto } = $props();

  const domain = $derived(workDomain(work.kind));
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

<!-- A ticket stub: the poster, a perforation, then what it is. -->
{#if available}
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
