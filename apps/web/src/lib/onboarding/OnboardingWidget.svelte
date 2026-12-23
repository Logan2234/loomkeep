<script lang="ts">
  // The mobile checklist uses a separate shell in OnboardingCard.
  import { useChecklistPanel } from "./checklist.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { welcomeCelebration } from "#lib/onboarding/onboarding-celebration.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fly } from "svelte/transition";
  import OnboardingChecklistRows from "./OnboardingChecklistRows.svelte";

  const checklist = useChecklistPanel();

  // The welcome tour's send-off opens the checklist for its glow.
  $effect(() => {
    if (!welcomeCelebration.startedAt) return;
    const timer = setTimeout(() => (checklist.open = true), 3300);
    return () => clearTimeout(timer);
  });
</script>

{#if checklist.steps.length > 0 && !layout.compact}
  <!-- items-end keeps the pill glued to the right edge regardless of the
       panel's own width — a plain block stack let the panel's 18rem width
       drag the pill along with it, so closing the panel visibly snapped the
       pill back rightward. bottom-24 clears the Quackback feedback launcher
       (WidgetIdentify.svelte), a fixed 48px bubble ~26px off the bottom edge
       in the same corner. -->
  <div class="fixed right-4 bottom-24 z-30 flex flex-col items-end gap-2">
    {#if checklist.open}
      <div
        transition:fly={{ duration: 220, y: 12, opacity: 0 }}
        data-welcome-glow
        style="transform-origin: bottom right;"
        class="border-border bg-surface w-96 overflow-hidden rounded-2xl border shadow-2xl">
        <div class="relative overflow-hidden px-4 pt-3.5 pb-3">
          <!-- Letterbox hairline + a soft amber wash behind the title, the
               same "marquee" language the rating cartouche uses elsewhere. -->
          <div
            class="from-accent/15 pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent">
          </div>
          <div class="relative flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Icon name="flag" class="text-accent h-4 w-4" />
              <h2 class="font-display text-sm font-bold tracking-tight">
                {m.gamification_premiere_seance_name()}
              </h2>
            </div>
            <button
              type="button"
              aria-label={m.common_close()}
              class="text-dim hover:text-fg hover:bg-surface-2 grid h-6 w-6 place-items-center rounded-full transition-colors"
              onclick={() => (checklist.open = false)}>
              <Icon name="x" class="h-3.5 w-3.5" />
            </button>
          </div>
          <p class="timecode text-dim relative mt-1 text-xs">
            {checklist.done} / {checklist.steps.length}
          </p>
        </div>
        <div class="border-border border-t p-2.5">
          <OnboardingChecklistRows
            steps={checklist.steps}
            onSkip={checklist.skip}
            busyKey={checklist.busyKey} />
        </div>
      </div>
    {/if}

    <button
      type="button"
      onclick={() => (checklist.open = !checklist.open)}
      aria-expanded={checklist.open}
      class="border-border bg-surface text-fg hover:border-accent hover:text-accent hover:shadow-accent/20 group flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl">
      <Icon
        name="flag"
        class="text-dim group-hover:text-accent h-4 w-4 transition-colors duration-200" />
      <span class="timecode">{checklist.done} / {checklist.steps.length}</span>
    </button>
  </div>
{/if}
