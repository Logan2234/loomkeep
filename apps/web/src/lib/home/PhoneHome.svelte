<script lang="ts">
  import { auth } from "#lib/auth/auth.svelte.js";
  import { useOnboardingChecklist } from "#lib/gamification/onboarding-checklist.svelte.js";
  import { currentHomeGate } from "#lib/home/gate.js";
  import {
    isContentSized,
    phoneBoxHeight,
    phoneWidgetSize,
    resolvePhoneLayout,
  } from "#lib/home/phone-layout.js";
  import { isFilled } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import HomeStarter from "./HomeStarter.svelte";
  import HomeWidget from "./HomeWidget.svelte";

  // The phone's own home (HOM-02): one column of widgets in the order its
  // editor keeps, apart from the desktop grid.
  const gate = $derived(currentHomeGate());
  const widgets = $derived(
    resolvePhoneLayout(auth.user?.homePhoneLayout, gate),
  );

  // Until a first title, a single screen to start from. The step is derived
  // live by the API, so the real home takes over as soon as one is added;
  // with gamification off the checklist is empty and the home shows as is.
  const checklist = useOnboardingChecklist();
  const starting = $derived(
    checklist.data?.steps.some((s) => s.key === "add_title" && !s.done) ??
      false,
  );

  // The window's width until the column is measured, so the first frame
  // already lays the shelves out at about their size.
  let measured = $state(0);
  const width = $derived(measured || window.innerWidth);
</script>

<div bind:clientWidth={measured}>
  {#if starting}
    <HomeStarter />
  {:else}
    <div class="v2:mt-6 v2:gap-8 flex flex-col gap-4">
      {#each widgets as widget (widget.id)}
        {@const size = phoneWidgetSize(widget, width)}
        <div
          data-welcome-land
          class={isFilled(widget.type) ? "home-ground p-4.5" : ""}
          style:height={isContentSized(widget.type)
            ? undefined
            : `${phoneBoxHeight(widget, width)}px`}>
          <HomeWidget widget={{ ...widget, x: 0, y: 0, w: 12, h: 1 }} {size} />
        </div>
      {/each}
    </div>
    <!-- In the V2, the page has it, for both shells. -->
    <div class="v2:hidden mt-6 flex justify-center">
      <a
        href="/app/settings/appearance/home"
        class="text-dim hover:text-fg inline-flex items-center gap-2 text-sm transition-colors">
        <Icon name="sliders" class="h-4 w-4" />
        {m.home_customize()}
      </a>
    </div>
  {/if}
</div>
