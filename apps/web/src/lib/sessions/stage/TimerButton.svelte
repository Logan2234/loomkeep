<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { scale } from "svelte/transition";
  import { formatClock, type SessionTimer } from "../session-timer.svelte.js";

  // The timer beside the page's main button: one press starts it, then the
  // button becomes its clock. Finishing is the main button's job.
  let { timer, disabled = false }: { timer: SessionTimer; disabled?: boolean } =
    $props();

  const reduced = prefersReducedMotion();
  let cancelling = $state(false);
  const elsewhere = $derived(timer.state === "elsewhere");
</script>

{#if timer.state !== "here"}
  <button
    type="button"
    class="btn btn-ghost h-12 gap-2 px-5 max-[389px]:grow max-[359px]:gap-1.5 max-[359px]:px-2"
    disabled={disabled || timer.busy || elsewhere}
    title={elsewhere ? m.session_timer_other_work() : undefined}
    onclick={timer.start}>
    <Icon name="timer" class="h-5 w-5" />
    {m.session_timer_short()}
  </button>
{:else}
  <div
    class="bg-surface-2 flex h-12 items-center rounded-[10px] pr-1 pl-4 max-[359px]:pr-0 max-[359px]:pl-2.5"
    in:scale={{ duration: reduced ? 0 : 180, start: 0.92 }}>
    <span
      class="font-display min-w-13 text-lg font-extrabold tabular-nums transition-opacity duration-200 {timer.paused
        ? 'opacity-50'
        : ''}"
      role="timer"
      aria-label={timer.paused
        ? m.session_timer_paused()
        : m.session_timer_running()}>
      {formatClock(timer.elapsedSeconds)}
    </span>
    <button
      type="button"
      class="stage-icon ml-1 max-[359px]:ml-0"
      aria-label={timer.paused
        ? m.session_timer_resume()
        : m.session_timer_pause()}
      title={timer.paused ? m.session_timer_resume() : m.session_timer_pause()}
      disabled={timer.busy}
      onclick={timer.toggle}>
      <Icon name={timer.paused ? "play" : "pause"} class="h-5 w-5" />
    </button>
    <button
      type="button"
      class="stage-icon"
      aria-label={m.session_timer_cancel()}
      title={m.session_timer_cancel()}
      onclick={() => (cancelling = true)}>
      <Icon name="x" class="h-5 w-5" />
    </button>
  </div>
{/if}

{#if cancelling && timer.state === "here"}
  <ConfirmationModal
    title={m.session_timer_cancel_title()}
    icon="timer"
    message={m.session_timer_cancel_message()}
    confirmLabel={m.session_timer_cancel()}
    danger
    busy={timer.busy}
    onConfirm={timer.cancel}
    onCancel={() => (cancelling = false)} />
{/if}
