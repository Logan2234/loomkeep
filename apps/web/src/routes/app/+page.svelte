<script lang="ts">
  import * as env from "$app/env/public";
  import { signalVersionLinkClicked } from "#lib/api/client.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import BetaBadge from "#lib/premium/BetaBadge.svelte";
  import HomeGrid from "#lib/home/HomeGrid.svelte";
  import HomeStatPills from "#lib/home/HomeStatPills.svelte";
  import PhoneHome from "#lib/home/PhoneHome.svelte";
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
  import { untrack } from "svelte";

  const widgets = $derived(
    resolveHomeLayout(auth.user?.homeLayout, currentHomeGate()),
  );

  let root = $state<HTMLElement>();
  $effect(() => {
    if (welcomeCelebration.startedAt && root) untrack(() => landHome(root!));
  });

  const greeting = $derived.by(() => {
    const h = new Date().getHours();
    if (h < 12) return m.home_greeting_morning();
    if (h < 18) return m.home_greeting_afternoon();
    return m.home_greeting_evening();
  });
</script>

<div bind:this={root} class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    icon="home"
    title={`${greeting}${auth.user ? ", " + auth.user.displayName : ""}.`}
    documentTitle={m.common_home()}
    hero />

  {#if layout.compact}
    {#if appConfig.gamificationEnabled}<HomeStatPills />{/if}
    <div data-welcome-land><OnboardingCard /></div>
  {/if}

  <StarterEntryCard />

  {#if layout.compact}<PhoneHome />{:else}<HomeGrid {widgets} />{/if}

  <p class="text-dim mt-8 flex items-center justify-center gap-2 text-xs">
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
