<script lang="ts">
  import { type LayoutProps } from "./$types";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { scanNotifications } from "#lib/api/client.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { trackBackHistory } from "#lib/shell/back-nav.svelte.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import BootSplash from "#lib/shell/BootSplash.svelte";
  import ChatLauncher from "#lib/chat/ChatLauncher.svelte";
  import CreatorPeek from "#lib/creators/peek/CreatorPeek.svelte";
  import ChatRealtime from "#lib/chat/ChatRealtime.svelte";
  import DeletionScheduledBanner from "#lib/shell/DeletionScheduledBanner.svelte";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import NotificationBell from "#lib/notifications/NotificationBell.svelte";
  import OnboardingWidget from "#lib/onboarding/OnboardingWidget.svelte";
  import { ELEVATED_SIDE_PANEL_BACKDROP_Z_INDEX } from "#lib/ui/overlay-layers.js";
  import { onboardingReplay } from "#lib/onboarding/onboarding-replay.svelte.js";
  import RealtimeConnection from "#lib/shell/RealtimeConnection.svelte";
  import DesktopSidebar from "#lib/shell/sidebars/DesktopSidebar.svelte";
  import SkipLink from "#lib/shell/SkipLink.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import MobileLayout from "#lib/shell/sidebars/MobileLayout.svelte";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import ProgrammeBoardDesktop from "#lib/ee/nav/ProgrammeBoardDesktop.svelte";
  import ProjectorDockDesktop from "#lib/ee/nav/ProjectorDockDesktop.svelte";
  import WidgetIdentify from "#lib/widgets/WidgetIdentify.svelte";
  import { navStyle } from "#lib/shell/nav-style.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { reauth } from "#lib/auth/reauth.svelte.js";
  import { LEGAL_VERSION } from "@loomkeep/shared/catalog";
  import { loadInstanceContact } from "#lib/api/config.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { fade } from "svelte/transition";
  import { scrollLock } from "#lib/actions/scroll-lock.js";
  import UnlockBubble from "./components/UnlockBubble.svelte";

  // An operator's own texts have no versions the app could follow.
  const needsTermsReacceptance = $derived(
    isHostedInstance() &&
      !!auth.user &&
      auth.user.acceptedTermsVersion !== LEGAL_VERSION,
  );

  const memberId = $derived(auth.user?.id);
  $effect(() => {
    if (memberId && !isHostedInstance()) void loadInstanceContact();
  });

  // "Dock" and "Programme" are premium nav skins (see nav-style.svelte.ts) —
  // fall back to the free "Marquee" rail whenever the flag is on and the
  // account isn't premium, regardless of what's still saved in
  // localStorage (e.g. a lapsed subscription).
  const eeLock = useEeLock();
  const navStyleLocked = $derived(eeLock.locked);
  const effectiveNavStyle = $derived(
    navStyleLocked ? "marquee" : navStyle.choice,
  );

  let { children }: LayoutProps = $props();

  trackBackHistory();

  // Every route under /app requires a session: belonging to this layout *is*
  // the gate, so there's no route allowlist to keep in sync when a screen is
  // added. Public surfaces live outside /app (landing, (auth)/, legal/).
  $effect(() => {
    // `apiUnreachable` means the session is unknown, not absent — bouncing to
    // /login there would log people out on a dropped connection. The
    // reconnect screen below takes over instead.
    if (bootstrap.ready && !bootstrap.apiUnreachable && !auth.isLoggedIn)
      void goto(
        `/login?redirectTo=${encodeURIComponent(page.url.pathname + page.url.search)}`,
        // The gated page never showed: it leaves nothing to go back to.
        { replace: true },
      );
  });

  // Once logged in, trigger this user's release scan (push/email digest
  // only — release rows never reach the in-app bell) instead of waiting for
  // the hourly cron.
  $effect(() => {
    if (bootstrap.ready && auth.isLoggedIn) void scanNotifications();
  });

  // The reconnect screen tries again by itself when the network returns.
  $effect(() => {
    if (!bootstrap.apiUnreachable || auth.isLoggedIn) return;
    const retry = () => bootstrap.retry();
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  });
</script>

{#if !bootstrap.ready}
  <BootSplash />
{:else if bootstrap.apiUnreachable && !auth.isLoggedIn}
  <div
    class="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
    <BrandMark class="h-18 w-18" />
    <div>
      <p class="timecode mb-3 text-xs">{m.app_offline_status()}</p>
      <h1 class="font-display text-xl font-extrabold tracking-tight">
        {m.app_offline_title()}
      </h1>
      <p class="text-dim mt-1 text-sm">{m.app_offline_body()}</p>
    </div>
    <button
      type="button"
      class="btn btn-primary"
      onclick={() => bootstrap.retry()}>
      {m.common_retry()}
    </button>
  </div>
{:else if auth.isLoggedIn}
  <SkipLink />
  <RealtimeConnection />
  <NotificationBell />
  <!-- Mounting triggers level-up bubbles; achievement unlocks can also arrive live. -->
  <UnlockBubble />
  <WidgetIdentify />
  <!-- The V2 keeps it on the home page. -->
  {#if !isUiV2()}<OnboardingWidget />{/if}
  <CreatorPeek />
  {#if appConfig.chatEnabled}
    <ChatRealtime />
    {#if !layout.compact}
      <ChatLauncher />
    {:else if chat.open}
      {#await import("#lib/chat/ChatSheet.svelte") then { default: ChatSheet }}
        <ChatSheet />
      {/await}
    {/if}
  {/if}

  <!-- Exactly one shell is mounted: rendering both and hiding one in CSS
       duplicated every `id` on the page, which broke `#section` anchors and
       `aria-describedby`. See layout.svelte.ts for why the choice isn't a
       plain `md:` width breakpoint. -->
  {#snippet content()}
    <DeletionScheduledBanner />
    {@render children()}
  {/snippet}
  {#if layout.compact}
    <MobileLayout navStyle={effectiveNavStyle}>
      {@render content()}
    </MobileLayout>
  {:else if effectiveNavStyle === "dock"}
    <ProjectorDockDesktop>
      {@render content()}
    </ProjectorDockDesktop>
  {:else if effectiveNavStyle === "board"}
    <ProgrammeBoardDesktop>
      {@render content()}
    </ProgrammeBoardDesktop>
  {:else}
    <DesktopSidebar>
      {@render content()}
    </DesktopSidebar>
  {/if}

  {#if needsTermsReacceptance}
    {#await import("#lib/auth/TermsReacceptance.svelte") then { default: TermsReacceptance }}
      <TermsReacceptance />
    {/await}
  {:else if !auth.user?.onboardedAt || onboardingReplay.active}
    <!-- Below the modals, so the avatar editor opens over it. -->
    <div
      class="bg-bg fixed inset-0"
      style:z-index={ELEVATED_SIDE_PANEL_BACKDROP_Z_INDEX}
      role="dialog"
      aria-modal="true"
      aria-label={m.common_welcome()}
      use:scrollLock
      transition:fade={{ duration: 200 }}>
      {#await import("#lib/onboarding/OnboardingWizard.svelte") then { default: OnboardingWizard }}
        <OnboardingWizard />
      {/await}
    </div>
  {/if}

  {#if reauth.reason}
    {#await import("#lib/auth/ReauthModal.svelte") then { default: ReauthModal }}
      <ReauthModal reason={reauth.reason} />
    {/await}
  {/if}
{/if}
