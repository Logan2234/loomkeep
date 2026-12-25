<script lang="ts">
  import { TAG_V2 } from "#lib/ui/tone.js";
  import { cappedCount } from "#lib/ui/format.js";
  import SeasonDecor from "#lib/seasons/SeasonDecor.svelte";
  import { useAdminUpdateAvailable } from "#lib/admin/admin-update.svelte.js";
  import { signOutAndRedirect } from "#lib/api/auth.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { useChatUnreadCount } from "#lib/chat/chat-unread.svelte.js";
  import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
  import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
  import { useMyLevel } from "#lib/gamification/my-level.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import EarlyAccessBadge from "#lib/premium/EarlyAccessBadge.svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { useReportsPendingCount } from "#lib/reports/reports-pending.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import {
    MESSAGES_HREF,
    profileHref as resolveProfileHref,
    visibleNavSections,
  } from "#lib/shell/navigation.js";
  import NewsBanner from "#lib/shell/NewsBanner.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { readStorage, writeStorage } from "#lib/ui/local-storage.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { browser } from "$app/env";
  import { navigating, page } from "$app/state";
  import { tick, type Snippet } from "svelte";
  import { fade, scale } from "svelte/transition";

  const reduced = prefersReducedMotion();

  const isV2 = isUiV2();
  /** From here on, an open menu leaves the page enough room to start open. */
  const ROOMY_PX = 1024;

  // In the V2, "pinned" is simply open: hovering no longer unfolds the menu.
  const storedPin = readStorage(STORAGE_KEYS.railPinned);
  let pinned = $state(
    storedPin === "true" ||
      (isV2 && storedPin === null && innerWidth >= ROOMY_PX),
  );
  let hovered = $state(false);

  // A rail link swaps the page under a stationary cursor, which can fire
  // mouseleave with no mouseenter to follow — the rail would collapse with
  // the mouse still on it. A leave mid-navigation says nothing about where
  // the pointer actually is.
  function onRailLeave() {
    if (navigating.to) return;
    hovered = false;
  }
  // Settings has a nav column of its own; keeping this one expanded next to
  // it reads as two sidebars for one page. The pin is a stored preference, so
  // it isn't cleared — only ignored here, and hover still opens the rail.
  const inSettings = $derived(page.url.pathname.startsWith("/app/settings"));
  // The V2 has no hover to fall back on: its button opens the menu there too,
  // until the settings are left.
  let openedInSettings = $state(false);
  $effect(() => {
    if (!inSettings) openedInSettings = false;
  });
  let expanded = $derived(
    (pinned && (!inSettings || openedInSettings)) || (hovered && !isV2),
  );

  let { children }: { children: Snippet } = $props();

  const chatUnread = useChatUnreadCount();
  const myLevel = useMyLevel();
  const reportsPending = useReportsPendingCount();
  const adminUpdate = useAdminUpdateAvailable();

  const inAdmin = $derived(page.url.pathname.startsWith("/app/admin"));
  const visibleSections = $derived(
    visibleNavSections({
      isDomainEnabled,
      socialEnabled: appConfig.socialEnabled,
      gamificationEnabled: appConfig.gamificationEnabled,
      messages: isV2 && appConfig.chatEnabled,
    }),
  );

  // "Mon profil" only exists when social is enabled — self-host without it
  // still needs a way to the account settings from the sidebar footer.
  const profileHref = $derived(resolveProfileHref());
  // Without social the name leads to the settings, which the V2 lists above it.
  const onProfile = $derived(
    page.url.pathname.startsWith(profileHref) &&
      !(isV2 && !appConfig.socialEnabled),
  );

  const signOut = signOutAndRedirect;

  function togglePinned() {
    pinned = !pinned;
    if (browser) {
      writeStorage(STORAGE_KEYS.railPinned, pinned ? "true" : "false");
    }
  }

  let foldButton = $state<HTMLButtonElement | null>(null);

  async function setOpen(open: boolean) {
    pinned = open;
    openedInSettings = open;
    writeStorage(STORAGE_KEYS.railPinned, String(open));
    // Folding swaps one button for the other: a keyboard stays on it.
    await tick();
    foldButton?.focus({ preventScroll: true });
  }

  // Scrollable nav: when the item list is taller than the viewport, the list
  // scrolls on its own while the actions below stay pinned. Fades at the top
  // and bottom edges signal that more items exist out of view.
  let navEl = $state<HTMLElement | null>(null);
  let atTop = $state(true);
  let atBottom = $state(true);

  function updateScroll() {
    const el = navEl;
    if (!el) return;
    atTop = el.scrollTop <= 1;
    atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
  }

  // Séance signature: a single tinted pill slides between items instead of
  // each one carrying its own static highlight — the marquee "chaser light"
  // landing on the current showtime. Measured off `aria-current="page"`
  // rather than tracked separately, so it always matches the real active
  // link.
  let indicatorTop = $state(0);
  let indicatorHeight = $state(0);
  let indicatorVisible = $state(false);

  function positionIndicator() {
    const el = navEl;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!active) {
      indicatorVisible = false;
      return;
    }
    indicatorTop = active.offsetTop;
    indicatorHeight = active.offsetHeight;
    indicatorVisible = true;
  }

  $effect(() => {
    window.addEventListener("resize", updateScroll);
    updateScroll();
    return () => window.removeEventListener("resize", updateScroll);
  });

  // Recompute when the rendered list changes height (rail width or admin vs
  // app navigation) or the active route changes.
  $effect(() => {
    void expanded;
    void inAdmin;
    void page.url.pathname;
    updateScroll();
    positionIndicator();
  });
</script>

{#snippet footerLink(link: {
  href: string;
  label: string;
  icon: IconName;
  marked: boolean;
})}
  {@const active = page.url.pathname.startsWith(link.href)}
  <a
    href={link.href}
    title={expanded ? undefined : link.label}
    aria-current={active ? "page" : undefined}
    class="flex w-full items-center overflow-hidden rounded-xl transition-colors {active
      ? 'bg-accent/15 text-accent'
      : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
    <span class="relative grid h-10 w-10 shrink-0 place-items-center">
      <Icon name={link.icon} class="h-5 w-5" />
      {#if link.marked}
        <span
          class="bg-accent ring-surface v2:ring-bg absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
          aria-hidden="true"></span
        ><span class="sr-only">{m.admin_update_badge()}</span>
      {/if}
    </span>
    <span
      class="text-sm font-semibold whitespace-nowrap transition-opacity duration-150 {expanded
        ? 'opacity-100'
        : 'opacity-0'}">
      {link.label}
    </span>
  </a>
{/snippet}

<div class="flex min-h-svh">
  <aside
    class="group/menu border-border bg-surface v2:border-transparent v2:bg-transparent sticky top-0 hidden h-svh shrink-0 flex-col overflow-hidden border-r px-3 py-3 transition-[width] duration-200 md:flex
    {expanded ? 'w-60' : 'w-16'}"
    onmouseenter={() => (hovered = true)}
    onmouseleave={onRailLeave}>
    {#if isV2}
      <!-- Folded, the logo turns into the button that opens the menu once the
           pointer is over it; a touch screen, without hover, always shows it. -->
      <div class="mb-2 flex h-10 items-center justify-between overflow-hidden">
        {#if expanded}
          <a href="/app" class="flex min-w-0 items-center overflow-hidden">
            <span class="relative grid h-10 w-10 shrink-0 place-items-center">
              <BrandMark class="text-fg h-6 w-6" />
              <span class="absolute top-2 left-3.5 h-7.5 w-7.5">
                <SeasonDecor slot="logo" />
              </span>
            </span>
            <span
              class="font-display text-lg font-extrabold whitespace-nowrap"
              in:fade={{ duration: reduced ? 0 : 150 }}>
              {m.common_loomkeep()}
            </span>
          </a>
          <button
            bind:this={foldButton}
            type="button"
            onclick={() => setOpen(false)}
            title={m.nav_collapse_menu()}
            aria-label={m.nav_collapse_menu()}
            class="text-dim hover:bg-surface-2 hover:text-fg grid h-10 w-10 shrink-0 place-items-center rounded-xl opacity-0 transition-[background-color,color,opacity] duration-150 group-hover/menu:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
            <Icon name="menu-collapse" class="h-5 w-5" />
          </button>
        {:else}
          <button
            bind:this={foldButton}
            type="button"
            onclick={() => setOpen(true)}
            title={m.nav_expand_menu()}
            aria-label={m.nav_expand_menu()}
            class="group/open text-dim hover:bg-surface-2 hover:text-fg relative grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors duration-150">
            <BrandMark
              class="text-fg h-6 w-6 transition-opacity duration-150 group-hover/menu:opacity-0 group-focus-visible/open:opacity-0 [@media(hover:none)]:opacity-0" />
            <span
              class="absolute top-2 left-3.5 h-7.5 w-7.5 transition-opacity duration-150 group-hover/menu:opacity-0 group-focus-visible/open:opacity-0 [@media(hover:none)]:opacity-0">
              <SeasonDecor slot="logo" />
            </span>
            <span
              class="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-150 group-hover/menu:opacity-100 group-focus-visible/open:opacity-100 [@media(hover:none)]:opacity-100">
              <Icon name="menu-expand" class="h-5 w-5" />
            </span>
          </button>
        {/if}
      </div>
    {:else}
      <div class="mb-2 flex items-center justify-between overflow-hidden">
        <a href="/app" class="flex min-w-0 items-center overflow-hidden">
          <span
            class="font-display text-accent relative grid h-10 w-10 shrink-0 place-items-center text-xl font-extrabold">
            <span class="v2:hidden">L</span>
            <BrandMark class="text-fg hidden h-6 w-6" />
            <span class="absolute top-2.5 left-3.5 h-7.5 w-7.5">
              <SeasonDecor slot="logo" />
            </span>
          </span>

          <span
            class="font-display text-lg font-extrabold whitespace-nowrap transition-opacity
            {expanded ? 'opacity-100' : 'opacity-0'}">
            {m.common_loomkeep()}
          </span>
        </a>

        {#if expanded}
          <button
            type="button"
            onclick={togglePinned}
            title={pinned ? m.nav_unpin_panel() : m.nav_pin_panel()}
            aria-label={pinned ? m.nav_unpin_panel() : m.nav_pin_panel()}
            aria-pressed={pinned}
            class="hover:bg-surface-2 text-dim grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors">
            <Icon name={pinned ? "pin-filled" : "pin"} class="h-4 w-4" />
          </button>
        {/if}
      </div>
    {/if}

    <div class="relative flex min-h-0 flex-1 flex-col">
      <nav
        bind:this={navEl}
        onscroll={updateScroll}
        class="lk-rail-scroll relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        <div
          class="bg-accent/15 pointer-events-none absolute inset-x-0 rounded-xl transition-[top,height,opacity] duration-300 ease-out {indicatorVisible
            ? 'opacity-100'
            : 'opacity-0'}"
          style="top: {indicatorTop}px; height: {indicatorHeight}px"
          aria-hidden="true">
        </div>

        {#if inAdmin}
          <a
            href="/app/admin"
            aria-current={page.url.pathname === "/app/admin"
              ? "page"
              : undefined}
            title={expanded ? undefined : m.common_overview()}
            class="flex w-full shrink-0 items-center overflow-hidden rounded-xl transition-colors {page
              .url.pathname === '/app/admin'
              ? 'text-accent'
              : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
            <span class="grid h-10 w-10 shrink-0 place-items-center">
              <Icon name="home" class="h-5 w-5" />
            </span>
            <span
              class="text-sm font-semibold whitespace-nowrap transition-opacity duration-150 {expanded
                ? 'opacity-100'
                : 'opacity-0'}">
              {m.common_overview()}
            </span>
          </a>

          {#each VISIBLE_ADMIN_NAV_GROUPS as group (group.label)}
            {#if expanded}
              <div
                class="text-dim text-micro v2:font-medium v2:tracking-normal v2:normal-case px-3 pt-3 pb-2 font-bold tracking-[0.13em] whitespace-nowrap uppercase">
                {group.label}
              </div>
            {:else}
              <div
                class="border-border v2:border-transparent mx-3 mt-4.75 mb-4 border-t"
                aria-hidden="true">
              </div>
            {/if}

            {#each group.items as item (item.href)}
              {@const active = item.match(page.url.pathname)}
              <a
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={expanded ? undefined : item.label}
                class="flex w-full shrink-0 items-center overflow-hidden rounded-xl transition-colors {active
                  ? 'text-accent'
                  : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}">
                <span
                  class="relative grid h-10 w-10 shrink-0 place-items-center">
                  <Icon name={item.icon} class="h-5 w-5" />
                  {#if item.href === "/app/admin/services" && adminUpdate.available}
                    <span
                      class="bg-accent ring-surface v2:ring-bg absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
                      aria-hidden="true"></span
                    ><span class="sr-only">{m.admin_update_badge()}</span>
                  {/if}
                  {#if item.href === "/app/admin/reports" && reportsPending.count > 0}
                    {#key reportsPending.count}
                      <span
                        in:scale|global={{
                          duration: reduced ? 0 : 200,
                          start: 0.5,
                        }}
                        class="bg-accent text-accent-fg absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.55rem] font-bold">
                        {cappedCount(reportsPending.count, 9)}
                      </span>
                    {/key}
                  {/if}
                </span>
                <span
                  class="text-sm font-semibold whitespace-nowrap transition-opacity duration-150 {expanded
                    ? 'opacity-100'
                    : 'opacity-0'}">
                  {item.label}
                </span>
              </a>
            {/each}
          {/each}
        {:else}
          {#each visibleSections as section (section.label)}
            {#if section.label && expanded}
              <div
                class="text-dim text-micro v2:font-medium v2:tracking-normal v2:normal-case px-3 pt-3 pb-2 font-bold tracking-widest whitespace-nowrap uppercase">
                {section.label}
              </div>
            {:else if section.label}
              <div
                class="border-border v2:border-transparent mx-3 mt-4.75 mb-4 border-t"
                aria-hidden="true">
              </div>
            {/if}

            {#each section.items as item (item.href)}
              {#if item.comingSoon}
                <!-- Planned domain: non-clickable, with a "Bientôt" badge. -->
                <div
                  title={expanded
                    ? undefined
                    : m.nav_coming_soon_title({ label: item.label })}
                  class="text-dim/70 flex shrink-0 cursor-default items-center overflow-hidden rounded-xl">
                  <span class="grid h-10 w-10 shrink-0 place-items-center">
                    <Icon name={item.icon} class="h-5 w-5" />
                  </span>
                  <span
                    class="flex flex-1 items-center gap-2 pr-2 transition-opacity
                  {expanded ? 'opacity-100' : 'opacity-0'}">
                    <span class="text-sm font-semibold whitespace-nowrap">
                      {item.label}
                    </span>
                    <span
                      class="bg-surface-2 text-dim ml-auto rounded-full px-2 py-0.5 text-[0.6rem] font-bold whitespace-nowrap {TAG_V2}">
                      {m.common_coming_soon()}
                    </span>
                  </span>
                </div>
              {:else}
                {@const active = item.match(page.url.pathname)}

                <a
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={expanded ? undefined : item.label}
                  class="
                flex shrink-0 items-center overflow-hidden rounded-xl
                transition-colors
                {active
                    ? 'text-accent'
                    : 'text-dim v2:text-soft hover:bg-surface-2 hover:text-fg'}
                ">
                  <span
                    class="relative grid h-10 w-10 shrink-0 place-items-center">
                    <Icon name={item.icon} class="h-5 w-5" />
                    {#if item.newBadgeKey && isFeatureNew(item.newBadgeKey)}
                      <span
                        class="bg-accent ring-surface v2:ring-bg absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2"
                        aria-hidden="true"></span>
                    {/if}
                    {#if item.href === MESSAGES_HREF && chatUnread.count > 0 && !expanded}
                      <span
                        class="bg-btn text-btn-fg absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-bold"
                        aria-hidden="true">
                        {cappedCount(chatUnread.count, 9)}
                      </span>
                    {/if}
                  </span>

                  <span
                    class="flex flex-1 items-center gap-1.5 text-sm font-semibold whitespace-nowrap transition-opacity
                  {expanded ? 'opacity-100' : 'opacity-0'}">
                    {item.label}
                    {#if item.newBadgeKey && isFeatureNew(item.newBadgeKey)}
                      <NewBadge />
                    {/if}
                    {#if item.domain && DOMAINS[item.domain].earlyAccess}
                      <EarlyAccessBadge />
                    {/if}
                    {#if item.href === MESSAGES_HREF && chatUnread.count > 0}
                      <span
                        class="bg-btn text-btn-fg mr-2 ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold">
                        {cappedCount(chatUnread.count, 99)}
                      </span>
                    {/if}
                  </span>
                </a>
              {/if}
            {/each}
          {/each}
        {/if}
      </nav>

      <div
        class="from-surface v2:from-bg pointer-events-none absolute inset-x-0 top-0 h-5 bg-linear-to-b to-transparent transition-opacity duration-150 {atTop
          ? 'opacity-0'
          : 'opacity-100'}"
        aria-hidden="true">
      </div>
      <div
        class="from-surface v2:from-bg pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-t to-transparent transition-opacity duration-150 {atBottom
          ? 'opacity-0'
          : 'opacity-100'}"
        aria-hidden="true">
      </div>
    </div>

    <div
      class="border-border v2:border-transparent mt-2 flex flex-col gap-1 border-t pt-2">
      {#if isV2 && !inAdmin}
        {@render footerLink({
          href: "/app/settings",
          label: m.common_settings(),
          icon: "gear",
          marked: false,
        })}
      {/if}
      {#if auth.isAdmin && !inAdmin}
        {@render footerLink({
          href: "/app/admin",
          label: m.common_admin(),
          icon: "shield",
          marked: adminUpdate.available,
        })}
      {/if}

      {#if !inAdmin}
        <div
          class="my-1 flex w-full gap-1 overflow-hidden {isV2 && !expanded
            ? 'flex-col'
            : 'items-center'}">
          <a
            href={profileHref}
            title={expanded ? undefined : auth.user?.displayName}
            class="hover:bg-surface-2 flex min-w-0 flex-1 items-center overflow-hidden rounded-xl transition-colors {onProfile
              ? 'bg-surface-2'
              : ''}">
            <span
              data-profile-target
              class="grid h-10 w-10 shrink-0 place-items-center rounded-lg">
              {#if auth.user}
                <Avatar
                  seed={auth.user.username}
                  url={auth.user.avatarUrl}
                  size={32} />
              {/if}
            </span>
            <span
              class="text-fg v2:ml-1 min-w-0 text-sm font-semibold transition-opacity duration-150 {expanded
                ? 'opacity-100'
                : 'opacity-0'}">
              <span class="block truncate">{auth.user?.displayName}</span>
              {#if myLevel.level !== null}
                <span class="text-dim block truncate text-xs font-medium">
                  {m.gamification_level({ level: myLevel.level })}
                </span>
              {/if}
            </span>
          </a>

          {#if expanded || isV2}
            <button
              type="button"
              onclick={signOut}
              title={m.common_logout()}
              aria-label={m.common_logout()}
              class="hover:bg-surface-2 text-dim hover:text-danger grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors">
              <Icon name="logout" class="h-4 w-4" />
            </button>
          {/if}
        </div>
      {:else}
        <a
          href="/app"
          title={expanded ? undefined : m.nav_back_to_app()}
          class="hover:bg-surface-2 hover:text-fg my-1 flex w-full items-center overflow-hidden rounded-xl transition-colors">
          <span class="grid h-10 w-10 shrink-0 place-items-center">
            <Icon name="chevron-left" class="h-5 w-5" />
          </span>
          <span
            class="text-sm font-semibold whitespace-nowrap transition-opacity duration-150 {expanded
              ? 'opacity-100'
              : 'opacity-0'}">
            {m.nav_app_label()}
          </span>
        </a>
      {/if}
    </div>
  </aside>

  <main id="main" class="min-w-0 flex-1">
    <NewsBanner />
    {#key page.url.pathname}
      {@render children()}
    {/key}
  </main>
</div>

<style>
  /* Hide the native scrollbar in the narrow rail; the edge fades convey that
     the list scrolls. */
  .lk-rail-scroll {
    scrollbar-width: none;
  }
  .lk-rail-scroll::-webkit-scrollbar {
    width: 0;
    height: 0;
  }
</style>
