<script lang="ts">
  // A saga in the V2's list: its posters, how far through it the user is, one
  // segment per work leading to that work, and what comes next.
  import SagaMenu from "./SagaMenu.svelte";
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import {
    sagaFocus,
    sagaMemberStatus,
    sagaUnfinished,
    type LibrarySagaView,
    type SagaFinishing,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatDate, joinMeta } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cubicOut } from "svelte/easing";
  import { scale } from "svelte/transition";
  import SagaFan from "./SagaFan.svelte";

  let {
    saga,
    waiting,
    finishing,
    adding,
    addButton,
    addLabel,
    onAdd,
    onFinish,
    onMore,
  }: {
    saga: LibrarySagaView;
    /** Its next work is announced, not out. */
    waiting: boolean;
    finishing: SagaFinishing;
    adding: boolean;
    addButton: string;
    addLabel: (title: string) => string;
    onAdd: (member: SagaMemberView) => void;
    onFinish: () => void;
    /** On a phone, the saga's sheet, which a long press opens too. */
    onMore: () => void;
  } = $props();

  const focus = $derived(sagaFocus(saga));
  let pointed = $state<SagaMemberView | null>(null);
</script>

<div
  role="listitem"
  data-saga={saga.key}
  class="group relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 @2xl:grid-cols-[auto_minmax(0,1fr)_auto] @2xl:gap-x-9">
  <SagaFan
    members={saga.members}
    focusId={focus.id}
    pointedId={pointed?.id ?? null} />

  <div class="flex min-w-0 flex-col gap-1">
    <div class="flex items-baseline gap-2.5 {layout.compact ? 'pr-9' : ''}">
      <!-- Stretched over the row: the row leads to the next work. -->
      <a
        href={focus.href}
        class="font-display focus-visible:after:outline-accent truncate text-lg font-bold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 @2xl:text-xl">
        {saga.title}
      </a>
      {#if saga.kind}
        <span class="text-dim hidden shrink-0 text-sm @2xl:inline">
          {saga.kind}
        </span>
      {/if}
    </div>
    <p class="text-soft text-sm">
      {finishing.progress({ seen: saga.seen, total: saga.released })}
    </p>

    <div
      class="relative z-10 flex"
      role="group"
      aria-label={m.library_saga_works()}>
      {#each saga.members as member (member.id)}
        <a
          href={member.href}
          aria-label={joinMeta(member.title, sagaMemberStatus(member))}
          class="group/segment flex h-6 min-w-0 flex-1 items-center px-px focus-visible:outline-none"
          onpointerenter={(e) => {
            if (e.pointerType === "mouse") pointed = member;
          }}
          onpointerleave={() => (pointed = null)}
          onfocus={() => (pointed = member)}
          onblur={() => (pointed = null)}>
          <span
            class="group-focus-visible/segment:ring-accent block h-1.5 w-full rounded-full transition-[height,filter] duration-150 group-hover/segment:h-2.5 group-hover/segment:brightness-125 group-focus-visible/segment:h-2.5 group-focus-visible/segment:ring-2 {member.segmentClass}"
          ></span>
        </a>
      {/each}
    </div>

    <p class="text-dim truncate text-sm">
      {#if pointed}
        <span class="text-fg">{pointed.title}</span>
        · {joinMeta(pointed.meta, sagaMemberStatus(pointed))}
      {:else if saga.next}
        {waiting
          ? m.media_sagas_next_release({ title: saga.next.title })
          : m.media_sagas_next({ title: saga.next.title })}
        {#if saga.next.meta}· {saga.next.meta}{/if}
      {:else if saga.finishedAt}
        {m.media_sagas_finished_on({ date: formatDate(saga.finishedAt) })}
      {:else}
        {m.library_status_completed()}
      {/if}
    </p>
  </div>

  <div
    class="relative z-10 flex items-center gap-1 @max-2xl:static @max-2xl:col-start-2 @max-2xl:-mt-1 @max-2xl:empty:hidden @2xl:min-w-37 @2xl:justify-end">
    {#if saga.next && !waiting}
      {#key saga.next.badge?.status}
        <div
          class="relative z-10"
          in:scale={{
            start: 0.7,
            duration: prefersReducedMotion() ? 0 : 220,
            easing: cubicOut,
          }}>
          {#if saga.next.badge}
            <TrackingStatusBadge {...saga.next.badge} />
          {:else}
            <button
              type="button"
              class="btn btn-ghost min-h-9 px-3.5 text-sm"
              aria-label={addLabel(saga.next.title)}
              disabled={adding}
              onclick={() => saga.next && onAdd(saga.next)}>
              <Icon name="plus" class="h-4 w-4" />
              {addButton}
            </button>
          {/if}
        </div>
      {/key}
    {/if}
    {#if sagaUnfinished(saga.members).length === 0}
      <!-- Nothing left to mark: no menu. -->
    {:else if layout.compact}
      <button
        type="button"
        class="btn-icon absolute -top-1 right-0 z-10 h-10 w-10"
        aria-label={m.common_more_actions()}
        aria-haspopup="dialog"
        onclick={onMore}>
        <Icon name="dots-vertical" class="h-4.5 w-4.5" />
      </button>
    {:else}
      <SagaMenu label={finishing.label} onclick={onFinish} />
    {/if}
  </div>
</div>
