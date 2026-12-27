<script lang="ts">
  import { type MenuEntry, useMenu } from "#lib/shell/menu.svelte.js";
  import MenuCount from "#lib/shell/MenuCount.svelte";
  import { type Snippet } from "svelte";

  import { page } from "$app/state";
  import { signOutAndRedirect } from "#lib/api/auth.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { useMyLevel } from "#lib/gamification/my-level.svelte.js";
  import NewsBanner from "#lib/shell/NewsBanner.svelte";
  import {
    ALERTS_HREF,
    profileHref as resolveProfileHref,
  } from "#lib/shell/navigation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { bell, bellLink } from "#lib/notifications/bell.svelte.js";

  let { children }: { children: Snippet } = $props();

  let open = $state(false);

  const menu = useMenu();
  const myLevel = useMyLevel();
  const profileHref = $derived(resolveProfileHref());

  const ADMIN: MenuEntry = {
    href: "/app/admin",
    icon: "shield",
    get label() {
      return m.common_admin();
    },
    match: (p) => p.startsWith("/app/admin"),
  };
  const SETTINGS: MenuEntry = {
    href: "/app/settings",
    icon: "gear",
    get label() {
      return m.common_settings();
    },
    match: (p) => p.startsWith("/app/settings"),
  };

  const signOut = signOutAndRedirect;
</script>

{#snippet railIcon(item: MenuEntry)}
  {@const active = item.match(page.url.pathname)}
  <a
    href={item.href}
    aria-current={active ? "page" : undefined}
    {...item.href === ALERTS_HREF ? bellLink() : {}}
    aria-label={item.label}
    class="nav-link relative grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors {active
      ? 'bg-accent/15 text-accent'
      : ' text-soft hover:bg-surface-2 '}">
    <Icon name={item.icon} class="h-5 w-5" />
    <!-- Said in words by the board, which opens on focus. -->
    <MenuCount
      count={menu.waiting(item.href)}
      max={9}
      class="bg-btn text-btn-fg absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-bold"
      aria-hidden="true" />
  </a>
{/snippet}

{#snippet boardLink(item: MenuEntry)}
  {@const active = item.match(page.url.pathname)}
  <a
    href={item.href}
    aria-current={active ? "page" : undefined}
    {...item.href === ALERTS_HREF ? bellLink() : {}}
    class="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors {active
      ? 'text-accent '
      : 'text-soft hover:bg-hover hover:text-fg '}">
    <span
      class="h-1.5 w-1.5 shrink-0 rounded-full {active
        ? 'bg-accent shadow-none '
        : 'bg-border '}"></span>
    {item.label}
    <MenuCount
      count={menu.waiting(item.href)}
      max={99}
      class="bg-btn text-btn-fg ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold" />
    {#if menu.hasUpdate(item.href)}
      <span class="bg-accent ml-auto h-2 w-2 rounded-full" aria-hidden="true"
      ></span
      ><span class="sr-only">{m.admin_update_badge()}</span>
    {/if}
    {#if item.newBadgeKey && isFeatureNew(item.newBadgeKey)}
      <span
        class="ml-auto h-1.5 w-1.5 rounded-full bg-[#f5b841]"
        aria-hidden="true"></span>
    {/if}
  </a>
{/snippet}

{#snippet accountLink(item: MenuEntry)}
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
      class="no-scrollbar sticky top-0 flex h-svh w-16 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-transparent bg-transparent py-4">
      {#each menu.sections as section, index (section.label)}
        {#if menu.inAdmin && index > 0}
          <div class="my-1 w-8 border-t border-transparent" aria-hidden="true">
          </div>
        {/if}
        {#each section.items as item (item.href)}
          {@render railIcon(item)}
        {/each}
      {/each}

      <div class="mt-auto flex flex-col items-center gap-1">
        {#if !menu.inAdmin}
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
      class="bg-surface text-fg fixed top-0 left-16 z-30 flex h-svh w-64 flex-col overflow-y-auto border-r border-transparent px-4 py-5 shadow-2xl transition-transform duration-200 ease-out {open &&
      !bell.open
        ? 'translate-x-0 opacity-100'
        : 'pointer-events-none -translate-x-4 opacity-0'}">
      {#each menu.sections as section (section.label)}
        {#if section.label}
          <p
            class="text-micro text-dim mt-4 mb-2 font-mono font-medium tracking-normal first:mt-0">
            {section.label}
          </p>
        {/if}
        {#each section.items as item (item.href)}
          {@render boardLink(item)}
        {/each}
      {/each}

      {#if menu.inAdmin}
        <a
          href="/app"
          class="text-soft hover:bg-hover hover:text-fg mt-4 flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold">
          <Icon name="chevron-left" class="h-4 w-4" />
          {m.nav_back_to_app()}
        </a>
      {:else}
        <div class="mt-auto border-t border-transparent pt-3">
          {@render accountLink(SETTINGS)}
          {#if auth.isAdmin}
            {@render accountLink(ADMIN)}
          {/if}

          <a
            href={profileHref}
            class="text-soft hover:bg-hover hover:text-fg flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold">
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
            class="text-dim hover:bg-hover hover:text-fg flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm font-semibold">
            <Icon name="logout" class="h-5 w-5" />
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
