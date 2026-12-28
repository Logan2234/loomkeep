<script lang="ts">
  import { goto } from "$app/navigation";
  import { m } from "#lib/paraglide/messages.js";
  import type { Invalidation } from "#lib/api/invalidations.js";
  import {
    sagaUnfinished,
    type SagaFinishing,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import SagaFinishModal from "./SagaFinishModal.svelte";
  import SagaMenu from "./SagaMenu.svelte";
  import SagaRail from "./SagaRail.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import type { Snippet } from "svelte";

  // The saga on a work's page, whatever its domain: a reel of segments, then
  // the works around the one on screen. Each domain wraps it with its own
  // query, statuses and "add" action.
  let {
    title,
    members,
    currentId,
    currentSeen,
    adding,
    onAdd,
    addLabel,
    square = false,
    action,
    finishing,
    progress = finishing?.progress,
    heading = m.work_saga_of({ title }),
    invalidates,
  }: {
    title: string;
    members: SagaMemberView[];
    currentId: string;
    /** The work on screen is finished: the moment its sequel is offered. */
    currentSeen: boolean;
    adding: boolean;
    onAdd: (member: SagaMemberView) => void;
    addLabel: (title: string) => string;
    /** Album covers rather than posters. */
    square?: boolean;
    /** The link at the end of the title's line, in place of the footer. */
    action?: Snippet;
    /** "Mark all as watched"; not on a discography. */
    finishing?: SagaFinishing;
    /** "2 of 3 watched", beside the heading. */
    progress?: SagaFinishing["progress"];
    /** The heading, when it isn't "Saga X". */
    heading?: string;
    /** What finishing them all touches. */
    invalidates?: Invalidation;
  } = $props();

  const canFinish = $derived(!!finishing && sagaUnfinished(members).length > 0);
  let confirming = $state(false);

  const current = $derived(members.findIndex((x) => x.id === currentId));
  // An announcement counts for nothing yet.
  const released = $derived(members.filter((x) => !x.upcoming));
  const seenCount = $derived(released.filter((x) => x.seen).length);

  // Finishing a work is the moment its sequel is most wanted: offer it then,
  // rather than leaving it to be searched for.
  let previousSeen: boolean | undefined;
  $effect(() => {
    const seen = currentSeen;
    const before = previousSeen;
    previousSeen = seen;
    if (before === undefined || before || !seen || current < 0) return;

    const next = members.find((x, i) => i > current && !x.seen && !x.dropped);
    if (!next) return;
    const open = {
      label: m.media_saga_next_open(),
      onSelect: () => void goto(next.href),
    };
    toast.action(
      m.media_saga_next_toast({ title: next.title }),
      next.badge
        ? [open]
        : [
            {
              label: m.media_saga_next_add(),
              onSelect: () => onAdd(next),
            },
            open,
          ],
      "success",
    );
  });
</script>

{#snippet finishMenu()}
  {#if finishing}
    <SagaMenu label={finishing.label} onclick={() => (confirming = true)} />
  {/if}
{/snippet}

{#if members.length > 1}
  <SideBlock
    title={heading}
    note={progress?.({ seen: seenCount, total: released.length })}
    action={canFinish ? finishMenu : action}>
    <SagaRail
      {title}
      {members}
      {currentId}
      {adding}
      {onAdd}
      {addLabel}
      {square} />
  </SideBlock>
{/if}

{#if confirming && finishing && invalidates}
  <SagaFinishModal
    {title}
    {members}
    {finishing}
    {invalidates}
    onclose={() => (confirming = false)} />
{/if}
