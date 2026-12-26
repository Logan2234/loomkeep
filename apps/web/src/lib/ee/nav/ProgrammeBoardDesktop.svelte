<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import { type Snippet } from "svelte";

  import { page } from "$app/state";
  import { signOutAndRedirect } from "#lib/api/auth.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import type { IconName } from "#lib/types/icon-name.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { useChatUnreadCount } from "#lib/chat/chat-unread.svelte.js";
  import { useMyLevel } from "#lib/gamification/my-level.svelte.js";
  import NewsBanner from "#lib/shell/NewsBanner.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    ALERTS_ENTRY,
    type Destination,
    ALERTS_HREF,
    MESSAGES_HREF,
    visibleNavSections,
    profileHref as resolveProfileHref,
  } from "#lib/shell/navigation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { bell, bellLink } from "#lib/notifications/bell.svelte.js";
  import { useAdminUpdateAvailable } from "#lib/admin/admin-update.svelte.js";
  import { useReportsPendingCount } from "#lib/reports/reports-pending.svelte.js";

  interface BoardLink {
    href: string;
    icon: IconName;
    label: string;
    match: (path: string) => boolean;
  }

  let { children }: { children: Snippet } = $props();

  let open = $state(false);

  const isV2 = isUiV2();
  const chatUnread = useChatUnreadCount();

  /** What waits behind an entry of the menu. */
  const waiting = (href: string): number =>
    href === MESSAGES_HREF
      ? chatUnread.count
      : href === ALERTS_HREF
        ? bell.badge
        : 0;
  const myLevel = useMyLevel();
  const reportsPending = useReportsPendingCount();
  const adminUpdate = useAdminUpdateAvailable();

  const inAdmin = $derived(page.url.pathname.startsWith("/app/admin"));
  const profileHref = $derived(resolveProfileHref());
  const visibleSections = $derived(
    visibleNavSections(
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

  const ADMIN: BoardLink = {
    href: "/app/admin",
    icon: "shield",
    get label() {
      return m.common_admin();
    },
    match: (p) => p.startsWith("/app/admin"),
  };
  const SETTINGS: BoardLink = {
    href: "/app/settings",
    icon: "gear",
    get label() {
      return m.common_settings();
    },
    match: (p) => p.startsWith("/app/settings"),
  };

  const signOut = signOutAndRedirect;
</script>

{#snippet railIcon(item: BoardLink)}
  {@const active = item.match(page.url.pathname)}
  <a
    href={item.href}
    aria-current={active ? "page" : undefined}
    {...item.href === ALERTS_HREF ? bellLink() : {}}
    aria-label={item.label}
    class="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors {active
      ? 'bg-accent/15 text-accent'
      : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
    <Icon name={item.icon} class="h-5 w-5" />
    {#if waiting(item.href) > 0}
      <!-- Said in words by the board, which opens on focus. -->
      <span
        class="bg-btn text-btn-fg absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-bold"
        aria-hidden="true">
        {cappedCount(waiting(item.href), 9)}
      </span>
    {/if}
  </a>
{/snippet}

{#snippet boardLink(item: Destination)}
  {@const active = item.match(page.url.pathname)}
  <a
    href={item.href}
    aria-current={active ? "page" : undefined}
    {...item.href === ALERTS_HREF ? bellLink() : {}}
    class="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors {active
      ? 'v2:text-accent text-[#f5b841]'
      : 'v2:text-soft v2:hover:bg-hover v2:hover:text-fg text-white/75 hover:bg-white/5 hover:text-white'}">
    <span
      class="h-1.5 w-1.5 shrink-0 rounded-full {active
        ? 'v2:bg-accent v2:shadow-none bg-[#f5b841] shadow-[0_0_6px_1px_#f5b841]'
        : 'v2:bg-border bg-white/15'}"></span>
    {item.label}
    {#if waiting(item.href) > 0}
      <span
        class="bg-btn text-btn-fg ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold">
        {cappedCount(waiting(item.href), 99)}
      </span>
    {/if}
    {#if item.newBadgeKey && isFeatureNew(item.newBadgeKey)}
      <span
        class="ml-auto h-1.5 w-1.5 rounded-full bg-[#f5b841]"
        aria-hidden="true"></span>
    {/if}
  </a>
{/snippet}

{#snippet accountLink(item: BoardLink)}
  {@const active = item.match(page.url.pathname)}
  <a
    href={item.href}
    aria-current={active ? "page" : undefined}
    class="hover:bg-hover hover:text-fg flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors {active
      ? 'text-accent'
      : 'text-soft'}">
    <Icon name={item.icon} class="h-5 w-5" />
    {item.label}
  </a>
{/snippet}

<div class="flex min-h-svh">
  <div
    data-menu
    class="relative hidden md:block"
    role="group"
    onmouseenter={() => (open = true)}
    onmouseleave={() => (open = false)}
    onfocusin={() => (open = true)}
    onfocusout={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) open = false;
    }}>
    <aside
      class="border-border bg-surface v2:border-transparent v2:bg-transparent no-scrollbar v2:overflow-y-auto sticky top-0 flex h-svh w-16 shrink-0 flex-col items-center gap-1 border-r py-4">
      {#if inAdmin}
        {@render railIcon({
          href: "/app/admin",
          icon: "home",
          label: m.common_overview(),
          match: (p) => p === "/app/admin",
        })}
        {#if isV2}{@render railIcon(ALERTS_ENTRY)}{/if}
        {#each VISIBLE_ADMIN_NAV_GROUPS as group (group.label)}
          <div
            class="v2:border-transparent my-1 w-8 border-t border-white/10"
            aria-hidden="true">
          </div>
          {#each group.items as item (item.href)}
            {@render railIcon(item)}
          {/each}
        {/each}
      {:else}
        {#each visibleSections as section (section.label ?? "primary")}
          {#each section.items as item (item.href)}
            {@render railIcon(item)}
          {/each}
        {/each}
        {#if auth.isAdmin && !isV2}
          {@render railIcon(ADMIN)}
        {/if}
      {/if}

      <div class="mt-auto flex flex-col items-center gap-1">
        {#if isV2 && !inAdmin}
          {@render railIcon(SETTINGS)}
          {#if auth.isAdmin}
            {@render railIcon(ADMIN)}
          {/if}
        {/if}
        {#if auth.user}
          <a
            href={profileHref}
            aria-label={auth.user.displayName}
            data-profile-target
            class="block rounded-md">
            <Avatar
              seed={auth.user.username}
              url={auth.user.avatarUrl}
              size={34} />
          </a>
        {/if}
      </div>
    </aside>

    <!-- Directory board overlay -->
    <div
      class="v2:border-transparent v2:bg-surface v2:text-fg v2:overflow-y-auto fixed top-0 left-16 z-30 flex h-svh w-64 flex-col border-r border-black/20 bg-[#0c0d10] px-4 py-5 text-[#ececea] shadow-2xl transition-transform duration-200 ease-out {open &&
      !bell.open
        ? 'translate-x-0 opacity-100'
        : 'pointer-events-none -translate-x-4 opacity-0'}">
      <p
        class="text-micro v2:hidden mb-4 font-mono font-bold tracking-[0.2em] text-[#f5b841]">
        {inAdmin ? m.nav_administration() : m.common_menu()}
      </p>

      {#if inAdmin}
        <a
          href="/app/admin"
          aria-current={page.url.pathname === "/app/admin" ? "page" : undefined}
          class="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors {page
            .url.pathname === '/app/admin'
            ? 'v2:text-accent text-[#f5b841]'
            : 'v2:text-soft v2:hover:bg-hover v2:hover:text-fg text-white/75 hover:bg-white/5 hover:text-white'}">
          <span
            class="h-1.5 w-1.5 shrink-0 rounded-full {page.url.pathname ===
            '/app/admin'
              ? 'v2:bg-accent v2:shadow-none bg-[#f5b841] shadow-[0_0_6px_1px_#f5b841]'
              : 'v2:bg-border bg-white/15'}"></span>
          {m.common_overview()}
        </a>
        {#if isV2}{@render boardLink(ALERTS_ENTRY)}{/if}
        {#each VISIBLE_ADMIN_NAV_GROUPS as group (group.label)}
          <p
            class="text-micro v2:text-dim v2:font-medium v2:tracking-normal mt-4 mb-2 font-mono font-bold tracking-[0.14em] text-white/40 first:mt-2">
            {group.label}
          </p>
          {#each group.items as item (item.href)}
            {@const active = item.match(page.url.pathname)}
            <a
              href={item.href}
              aria-current={active ? "page" : undefined}
              class="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors {active
                ? 'v2:text-accent text-[#f5b841]'
                : 'v2:text-soft v2:hover:bg-hover v2:hover:text-fg text-white/75 hover:bg-white/5 hover:text-white'}">
              <span
                class="h-1.5 w-1.5 shrink-0 rounded-full {active
                  ? 'v2:bg-accent v2:shadow-none bg-[#f5b841] shadow-[0_0_6px_1px_#f5b841]'
                  : 'v2:bg-border bg-white/15'}"></span>
              {item.label}
              {#if item.href === "/app/admin/services" && adminUpdate.available}
                <span
                  class="ml-auto h-2 w-2 rounded-full bg-[#f5b841]"
                  aria-hidden="true"></span
                ><span class="sr-only">{m.admin_update_badge()}</span>
              {/if}
              {#if item.href === "/app/admin/reports" && reportsPending.count > 0}
                <span
                  class="text-micro ml-auto rounded-full bg-[#f5b841] px-1.5 font-bold text-[#1a1406]">
                  {cappedCount(reportsPending.count, 9)}
                </span>
              {/if}
            </a>
          {/each}
        {/each}
        <a
          href="/app"
          class="v2:text-soft v2:hover:bg-hover v2:hover:text-fg mt-4 flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-white/75 hover:bg-white/5 hover:text-white">
          <Icon name="chevron-left" class="h-4 w-4" />
          {m.nav_back_to_app()}
        </a>
      {:else}
        {#each visibleSections as section (section.label ?? "primary")}
          {#if section.label}
            <p
              class="text-micro v2:text-dim v2:font-medium v2:tracking-normal mt-4 mb-2 font-mono font-bold tracking-[0.14em] text-white/40 first:mt-0">
              {isV2 ? section.label : section.label.toUpperCase()}
            </p>
          {/if}
          {#each section.items as item (item.href)}
            {@render boardLink(item)}
          {/each}
        {/each}

        {#if auth.isAdmin && !isV2}
          <p
            class="text-micro v2:text-dim v2:font-medium v2:tracking-normal mt-4 mb-2 font-mono font-bold tracking-[0.14em] text-white/40">
            {m.nav_administration()}
          </p>
          <a
            href="/app/admin"
            class="v2:text-soft v2:hover:bg-hover v2:hover:text-fg flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold text-white/75 hover:bg-white/5 hover:text-white">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-white/15"></span>
            {m.common_admin()}
          </a>
        {/if}

        <div
          class="v2:border-transparent v2:mt-auto mt-5 border-t border-white/10 pt-3">
          {#if isV2}
            {@render accountLink(SETTINGS)}
            {#if auth.isAdmin}
              {@render accountLink(ADMIN)}
            {/if}
          {/if}
          <a
            href={profileHref}
            class="v2:text-soft v2:hover:bg-hover v2:hover:text-fg flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold text-white/75 hover:bg-white/5 hover:text-white">
            {#if auth.user}
              <Avatar
                seed={auth.user.username}
                url={auth.user.avatarUrl}
                size={20} />
            {/if}
            <span class="min-w-0">
              <span class="block truncate">{auth.user?.displayName}</span>
              {#if myLevel.level !== null}
                <span class="text-dim block text-xs font-medium">
                  {m.gamification_level({ level: myLevel.level })}
                </span>
              {/if}
            </span>
          </a>
          <button
            type="button"
            onclick={signOut}
            class="v2:text-dim v2:hover:bg-hover v2:hover:text-fg flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm font-semibold text-white/50 hover:bg-white/5 hover:text-white">
            <Icon name="logout" class="v2:h-5 v2:w-5 h-4 w-4" />
            {m.common_logout()}
          </button>
        </div>
      {/if}
    </div>
  </div>

  <main id="main" class="min-w-0 flex-1">
    <NewsBanner />
    {#key page.url.pathname}
      {@render children()}
    {/key}
  </main>
</div>
