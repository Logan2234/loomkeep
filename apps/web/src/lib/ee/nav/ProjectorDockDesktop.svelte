<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import { type Snippet } from "svelte";

  import { page } from "$app/state";
  import { signOutAndRedirect } from "#lib/api/auth.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { useChatUnreadCount } from "#lib/chat/chat-unread.svelte.js";
  import NewsBanner from "#lib/shell/NewsBanner.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    ALERTS_ENTRY,
    type Destination,
    ALERTS_HREF,
    MESSAGES_HREF,
    visibleNavItems,
    profileHref as resolveProfileHref,
  } from "#lib/shell/navigation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { bell, bellLink } from "#lib/notifications/bell.svelte.js";
  import { useAdminUpdateAvailable } from "#lib/admin/admin-update.svelte.js";
  import { useReportsPendingCount } from "#lib/reports/reports-pending.svelte.js";

  let { children }: { children: Snippet } = $props();

  const isV2 = isUiV2();
  const chatUnread = useChatUnreadCount();

  /** What waits behind an entry of the menu. */
  const waiting = (href: string): number =>
    href === MESSAGES_HREF
      ? chatUnread.count
      : href === ALERTS_HREF
        ? bell.badge
        : 0;
  const reportsPending = useReportsPendingCount();
  const adminUpdate = useAdminUpdateAvailable();

  const inAdmin = $derived(page.url.pathname.startsWith("/app/admin"));
  const profileHref = $derived(resolveProfileHref());
  const flatItems = $derived(
    visibleNavItems(
      {
        isDomainEnabled,
        socialEnabled: appConfig.socialEnabled,
        gamificationEnabled: appConfig.gamificationEnabled,
        messages: isV2 && appConfig.chatEnabled,
        alerts: isV2,
      },
      { includeComingSoon: false },
    ),
  );

  // The V2 lists more: its buttons shrink so the dock never outgrows a low
  // window. Around the entries: settings, admin, avatar and sign-out, then
  // the gaps, dividers and paddings.
  const BUTTONS_BELOW = 4;
  const itemSize = $derived(
    isV2 && !inAdmin
      ? `clamp(1.75rem, calc((100svh - 9rem) / ${flatItems.length + BUTTONS_BELOW}), 2.75rem)`
      : "2.75rem",
  );

  const signOut = signOutAndRedirect;
</script>

{#snippet entry(item: Destination)}
  {@const active = item.match(page.url.pathname)}
  <div class="group relative">
    <a
      href={item.href}
      aria-current={active ? "page" : undefined}
      {...item.href === ALERTS_HREF ? bellLink() : {}}
      aria-label={waiting(item.href) > 0
        ? m.nav_waiting({
            label: item.label,
            count: waiting(item.href),
          })
        : item.label}
      class="relative grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110 {active
        ? 'bg-accent/15 text-accent'
        : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
      <Icon name={item.icon} class="h-5 w-5" />
      {#if item.newBadgeKey && isFeatureNew(item.newBadgeKey)}
        <span
          class="bg-accent ring-surface absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
          aria-hidden="true"></span>
      {/if}
      {#if waiting(item.href) > 0}
        <span
          class="bg-btn text-btn-fg absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-bold">
          {cappedCount(waiting(item.href), 9)}
        </span>
      {/if}
    </a>
    <span
      class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-has-aria-expanded:opacity-0">
      {item.label}
    </span>
  </div>
{/snippet}

<div class="flex min-h-svh">
  <!-- Centred in the window rather than in the page, which may be shorter. -->
  <div
    class="v2:sticky v2:top-0 v2:z-40 v2:flex v2:h-svh v2:items-center contents">
    <aside
      data-menu
      style="--dock-item: {itemSize}"
      class="border-border bg-surface/90 v2:static v2:translate-y-0 sticky top-1/2 z-40 hidden h-fit -translate-y-1/2 flex-col gap-1 rounded-2xl border p-2 shadow-xl backdrop-blur md:ml-4 md:flex">
      {#if inAdmin}
        <div class="group relative">
          <a
            href="/app/admin"
            aria-label={m.common_overview()}
            aria-current={page.url.pathname === "/app/admin"
              ? "page"
              : undefined}
            class="grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110 {page
              .url.pathname === '/app/admin'
              ? 'bg-accent/15 text-accent'
              : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
            <Icon name="home" class="h-5 w-5" />
          </a>
          <span
            class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
            {m.common_overview()}
          </span>
        </div>
        {#if isV2}{@render entry(ALERTS_ENTRY)}{/if}
        <div class="border-border my-1 border-t"></div>
        {#each VISIBLE_ADMIN_NAV_GROUPS as group (group.label)}
          <div class="border-border my-1 w-7 border-t" aria-hidden="true"></div>
          {#each group.items as item (item.href)}
            {@const active = item.match(page.url.pathname)}
            <div class="group relative">
              <a
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                class="relative grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110 {active
                  ? 'bg-accent/15 text-accent'
                  : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
                <Icon name={item.icon} class="h-5 w-5" />
                {#if item.href === "/app/admin/services" && adminUpdate.available}
                  <span
                    class="bg-accent ring-surface absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
                    aria-hidden="true"></span
                  ><span class="sr-only">{m.admin_update_badge()}</span>
                {/if}
                {#if item.href === "/app/admin/reports" && reportsPending.count > 0}
                  <span
                    class="bg-accent text-accent-fg absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.55rem] font-bold">
                    {cappedCount(reportsPending.count, 9)}
                  </span>
                {/if}
              </a>
              <span
                class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
                {item.label}
              </span>
            </div>
          {/each}
        {/each}
        <div class="border-border my-1 border-t"></div>
        <div class="group relative">
          <a
            href="/app"
            aria-label={m.nav_back_to_app()}
            class="text-dim hover:bg-surface-2 hover:text-fg grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110">
            <Icon name="chevron-left" class="h-5 w-5" />
          </a>
          <span
            class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
            {m.nav_back_to_app()}
          </span>
        </div>
      {:else}
        {#each flatItems as item (item.href)}
          {@render entry(item)}
        {/each}

        {#if isV2}
          {@const inSettings = page.url.pathname.startsWith("/app/settings")}
          <div class="border-border my-1 border-t"></div>
          <div class="group relative">
            <a
              href="/app/settings"
              aria-label={m.common_settings()}
              aria-current={inSettings ? "page" : undefined}
              class="grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110 {inSettings
                ? 'bg-accent/15 text-accent'
                : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
              <Icon name="gear" class="h-5 w-5" />
            </a>
            <span
              class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
              {m.common_settings()}
            </span>
          </div>
        {/if}

        {#if auth.isAdmin}
          <div class="border-border v2:hidden my-1 border-t"></div>
          <div class="group relative">
            <a
              href="/app/admin"
              aria-label={m.common_admin()}
              class="text-dim v2:text-soft hover:bg-surface-2 hover:text-fg relative grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-all duration-150 ease-out group-hover:scale-110">
              <Icon name="shield" class="h-5 w-5" />
              {#if adminUpdate.available}
                <span
                  class="bg-accent ring-surface absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
                  aria-hidden="true"></span>
              {/if}
            </a>
            <span
              class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
              {m.common_admin()}
            </span>
          </div>
        {/if}

        <div class="border-border my-1 border-t"></div>
        <div class="group relative">
          <a
            href={profileHref}
            aria-label={auth.user?.displayName}
            data-profile-target
            class="grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-transform duration-150 ease-out group-hover:scale-110">
            {#if auth.user}
              <Avatar
                seed={auth.user.username}
                url={auth.user.avatarUrl}
                size={30} />
            {/if}
          </a>
          <span
            class="bg-fg text-bg pointer-events-none absolute top-1/2 left-full ml-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
            {auth.user?.displayName}
          </span>
        </div>
        <button
          type="button"
          onclick={signOut}
          aria-label={m.common_logout()}
          class="hover:bg-surface-2 text-dim hover:text-danger grid h-(--dock-item) w-(--dock-item) place-items-center rounded-xl transition-colors">
          <Icon name="logout" class="h-4 w-4" />
        </button>
      {/if}
    </aside>
  </div>

  <main id="main" class="min-w-0 flex-1">
    <NewsBanner />
    {#key page.url.pathname}
      {@render children()}
    {/key}
  </main>
</div>
