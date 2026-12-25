<script lang="ts">
  import * as env from "$app/env/public";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import HomeLayoutEditor from "#lib/home/HomeLayoutEditor.svelte";
  import PhoneHomeEditor from "#lib/home/PhoneHomeEditor.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { signalVersionLinkClicked } from "#lib/api/client.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import BetaBadge from "#lib/premium/BetaBadge.svelte";
  import HomeGrid from "#lib/home/HomeGrid.svelte";
  import HomeStatPills from "#lib/home/HomeStatPills.svelte";
  import PhoneHome from "#lib/home/PhoneHome.svelte";
  import FirstSteps from "#lib/onboarding/FirstSteps.svelte";
  import OnboardingCard from "#lib/onboarding/OnboardingCard.svelte";
  import StarterEntryCard from "#lib/starter/StarterEntryCard.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { GITHUB_REPO_URL } from "#lib/constants/external-links.js";
  import { currentHomeGate } from "#lib/home/gate.js";
  import { resolveHomeLayout } from "#lib/home/layout.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    landHome,
    welcomeCelebration,
  } from "#lib/onboarding/onboarding-celebration.svelte.js";
  import { homeGlow } from "#lib/home/glow.svelte.js";
  import SeasonDecor from "#lib/seasons/SeasonDecor.svelte";
  import { seasonOn } from "#lib/seasons/seasons.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { untrack } from "svelte";
  import { fade } from "svelte/transition";

  const widgets = $derived(
    resolveHomeLayout(auth.user?.homeLayout, currentHomeGate()),
  );

  const reduced = prefersReducedMotion();

  let root = $state<HTMLElement>();
  $effect(() => {
    if (welcomeCelebration.startedAt && root) untrack(() => landHome(root!));
  });

  // Customising happens on the page itself in the V2, at an address the
  // settings link to and "back" leaves.
  const customizing = $derived(
    isUiV2() && page.url.searchParams.has("customize"),
  );
  const stopCustomizing = () => goto("/app", { replaceState: true });

  const greeting = $derived.by(() => {
    const h = new Date().getHours();
    if (h < 12) return m.home_greeting_morning();
    if (h < 18) return m.home_greeting_afternoon();
    return m.home_greeting_evening();
  });
</script>

<div
  bind:this={root}
  data-season={seasonOn(new Date())?.id}
  class="v2:relative v2:isolate mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  {#if homeGlow.tint}
    <div
      class="glow"
      style:--tint={homeGlow.tint}
      aria-hidden="true"
      transition:fade={{ duration: reduced ? 0 : 600 }}>
    </div>
  {/if}

  <PageHeader
    icon={customizing ? "sliders" : "home"}
    title={customizing
      ? m.home_customize()
      : `${greeting}${auth.user ? ", " + auth.user.displayName : ""}.`}
    documentTitle={m.common_home()}
    class={customizing ? "mb-2" : "mb-4 md:mb-8"}
    hero />

  {#if customizing}
    {#if layout.compact}
      <PhoneHomeEditor ondone={stopCustomizing} />
    {:else}
      <HomeLayoutEditor ondone={stopCustomizing} />
    {/if}
  {:else}
    <SeasonDecor slot="header" />
    {#if layout.compact}
      {#if appConfig.gamificationEnabled}<HomeStatPills />{/if}
      {#if !isUiV2()}
        <div data-welcome-land><OnboardingCard /></div>
      {/if}
    {/if}

    {#if isUiV2()}<FirstSteps />{:else}<StarterEntryCard />{/if}

    {#if layout.compact}<PhoneHome />{:else}<HomeGrid {widgets} />{/if}

    {#if isUiV2()}
      <div class="mt-10 flex justify-center">
        <a href="/app?customize" class="btn-text text-dim gap-2 text-sm">
          <Icon name="sliders" class="h-4 w-4" />
          {m.home_customize()}
        </a>
      </div>
    {/if}
  {/if}

  <!-- The V2 only keeps it in the settings. -->
  <p
    class="text-dim v2:hidden mt-8 flex items-center justify-center gap-2 text-xs">
    <a
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      onclick={() => signalVersionLinkClicked()}
      class="btn-text font-normal {appConfig.version ? '' : 'invisible'}">
      {m.app_version({ version: appConfig.version })}
      {#if appConfig.gitSha && appConfig.gitSha !== "unknown"}
        <span class="opacity-60">({appConfig.gitSha})</span>
      {/if}
    </a>
    {#if env.PUBLIC_IS_BETA === "true"}<BetaBadge />{/if}
  </p>
</div>

<style>
  /* Registered so that a change of poster fades from one colour to the next:
     a gradient can't be animated, the colour inside it can. */
  @property --glow {
    syntax: "<color>";
    inherits: false;
    initial-value: transparent;
  }

  /* The light of the featured poster, on the page behind every block. It
     reaches past the column on the left only: to the right it would let the
     page scroll sideways. */
  .glow {
    --glow: var(--tint);
    --strength: 18%;
    position: absolute;
    /* Never above the page's top: the announcement banner sits there. */
    inset: 0 0 auto -16rem;
    z-index: -1;
    height: 49rem;
    background: radial-gradient(
      30rem 26rem at 27rem 11rem,
      color-mix(in srgb, var(--glow) var(--strength), transparent),
      transparent
    );
    transition: --glow 600ms ease-out;
    pointer-events: none;
  }

  :global(.dark) .glow {
    --strength: 30%;
  }

  @media (width < 48rem) {
    .glow {
      background: radial-gradient(
        24rem 24rem at 22rem 9rem,
        color-mix(in srgb, var(--glow) var(--strength), transparent),
        transparent
      );
    }
  }
</style>
