<script lang="ts">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { type SessionDomain } from "@loomkeep/shared/contracts";
  import { slide } from "svelte/transition";
  import ConfirmationModal from "../ui/ConfirmationModal.svelte";
  import Icon from "../ui/Icon.svelte";
  import { createSessionTimer, formatClock } from "./session-timer.svelte.js";

  let {
    domain,
    entryId,
    disabled = false,
    compact = false,
    onFinish,
  }: {
    domain: SessionDomain;
    entryId: string;
    disabled?: boolean;
    compact?: boolean;
    onFinish: (elapsedSeconds: number) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  let confirmCancel = $state(false);
  const timer = createSessionTimer(() => ({
    domain,
    entryId,
    onFinish,
    onCancelled: () => (confirmCancel = false),
  }));
</script>

{#if timer.state === "idle"}
  <button
    transition:slide|global={{ duration: reduced ? 0 : 180 }}
    type="button"
    class="btn btn-ghost border-border border {compact
      ? 'px-3 text-sm'
      : 'w-full'}"
    disabled={disabled || timer.busy}
    onclick={() => timer.start()}>
    <Icon name="timer" class="h-4 w-4" />
    {m.session_timer_start()}
  </button>
{:else if timer.state === "here"}
  <div
    transition:slide|global={{ duration: reduced ? 0 : 220 }}
    class="border-accent/35 bg-accent/6 w-full basis-full rounded-xl border p-3">
    <div class="flex items-center justify-between gap-3">
      <div>
        <p class="timecode text-dim text-micro tracking-[0.14em] uppercase">
          {timer.paused ? m.session_timer_paused() : m.session_timer_running()}
        </p>
        <p class="font-display mt-1 text-2xl font-extrabold tabular-nums">
          {formatClock(timer.elapsedSeconds)}
        </p>
      </div>
      <div class="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          disabled={timer.busy}
          onclick={() => timer.toggle()}>
          {timer.paused ? m.session_timer_resume() : m.session_timer_pause()}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          disabled={timer.busy}
          onclick={timer.finish}>
          {m.common_finish()}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          aria-label={m.session_timer_cancel()}
          onclick={() => (confirmCancel = true)}>
          ×
        </button>
      </div>
    </div>
  </div>
{:else}
  <p
    transition:slide|global={{ duration: reduced ? 0 : 180 }}
    class="border-border text-dim w-full basis-full rounded-xl border px-3 py-2.5 text-sm">
    {m.session_timer_other_work()}
  </p>
{/if}

{#if confirmCancel}
  <ConfirmationModal
    title={m.session_timer_cancel_title()}
    message={m.session_timer_cancel_message()}
    confirmLabel={m.session_timer_cancel()}
    danger
    busy={timer.busy}
    onConfirm={() => timer.cancel()}
    onCancel={() => (confirmCancel = false)} />
{/if}
