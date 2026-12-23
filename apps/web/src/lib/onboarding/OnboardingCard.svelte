<script lang="ts">
  // The compact shell's checklist, at the head of the home page.
  import { useChecklistPanel } from "./checklist.svelte";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import OnboardingChecklistRows from "./OnboardingChecklistRows.svelte";

  const checklist = useChecklistPanel();
</script>

{#if checklist.steps.length > 0}
  <button
    type="button"
    onclick={() => (checklist.open = true)}
    data-welcome-glow
    class="card active:bg-surface-2 mb-4 flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors duration-150">
    <span
      class="border-accent/40 bg-accent/10 grid h-8 w-8 shrink-0 place-items-center rounded-full border">
      <Icon name="flag" class="text-accent h-4 w-4" />
    </span>
    <span class="min-w-0 flex-1">
      <span class="text-fg block text-xs font-semibold">
        {m.gamification_premiere_seance_name()}
      </span>
      <span class="text-dim timecode text-micro block">
        {checklist.done} / {checklist.steps.length}
      </span>
    </span>
    <Icon name="chevron-right" class="text-dim h-4 w-4 shrink-0" />
  </button>
{/if}

{#if checklist.open}
  <Drawer
    onclose={() => (checklist.open = false)}
    labelledby="onboarding-checklist-title">
    <div
      data-drawer-scroll
      class="min-h-0 flex-1 touch-pan-y overflow-y-auto px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <h2
        id="onboarding-checklist-title"
        class="font-display mb-3 text-lg font-bold">
        {m.gamification_premiere_seance_name()}
      </h2>
      <OnboardingChecklistRows
        steps={checklist.steps}
        onSkip={checklist.skip}
        busyKey={checklist.busyKey} />
    </div>
  </Drawer>
{/if}
