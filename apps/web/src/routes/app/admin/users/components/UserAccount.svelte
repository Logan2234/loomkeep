<script lang="ts">
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";

  import { appConfig } from "#lib/shell/config.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
    formatRelative,
  } from "#lib/ui/format.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { levelForXp } from "@loomkeep/shared/rules";
  import { m } from "#lib/paraglide/messages.js";
  import OverviewFigure from "../../OverviewFigure.svelte";
  import UserAccountHeader from "./UserAccountHeader.svelte";
  import { PANELS } from "./account-snippets.svelte";
  import UserAlerts from "./UserAlerts.svelte";
  import UserIdentitySection from "./UserIdentitySection.svelte";
  import UserLibrarySection from "./UserLibrarySection.svelte";
  import UserSecuritySection from "./UserSecuritySection.svelte";
  import UserPreferencesSection from "./UserPreferencesSection.svelte";
  import UserSocialSection from "./UserSocialSection.svelte";
  import UserModerationSection from "./UserModerationSection.svelte";
  import UserSensitiveSection from "./UserSensitiveSection.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  // Role, plan, XP and status show here and in the accounts list alike.
  const libraryTotal = $derived(
    Object.values(user.libraryCounts).reduce((sum, n) => sum + n, 0),
  );
  const failedImports = $derived(
    detail.imports.filter((run) => run.status === "FAILURE").length,
  );
  const SECTIONS = $derived([
    { id: "account", label: m.common_account() },
    { id: "library", label: m.common_library() },
    { id: "security", label: m.common_security() },
    { id: "preferences", label: m.admin_user_section_preferences() },
    { id: "social", label: m.common_social() },
    { id: "moderation", label: m.admin_user_section_moderation() },
    { id: "sensitive", label: m.admin_users_sensitive_area() },
  ]);
  let activeSection = $state("account");

  // The V2 shows one part at a time, kept in the address.
  const v2 = isUiV2();
  type Part = "account" | "library" | "security" | "preferences" | "social";
  const tabs: SelectOption<Part>[] = [
    { value: "account", label: m.common_account() },
    { value: "library", label: m.common_library() },
    { value: "security", label: m.common_security() },
    { value: "preferences", label: m.admin_user_section_preferences() },
    { value: "social", label: m.admin_user_section_social() },
  ];
  const tab = $derived<Part>(
    tabs.find(({ value }) => value === page.url.searchParams.get("tab"))
      ?.value ?? "account",
  );
  const tabHref = (value: Part) =>
    withSearchParams(page.url, { tab: value === "account" ? null : value });

  function changeTab(value: Part) {
    void goto(tabHref(value), { replace: true, reset: false });
  }

  // Highlights the section being read in the side menu.
  function observeSection(node: HTMLElement) {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) activeSection = node.id;
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
</script>

{#snippet sectionTitle(text: string)}
  <h2 class="font-display mb-3 flex items-center gap-3 text-lg font-bold">
    {text}
    <span class="bg-border h-px flex-1"></span>
  </h2>
{/snippet}

<div class="pb-10">
  <a
    href="/app/admin/users"
    class="text-dim hover:text-fg mb-3 inline-flex items-center gap-1 text-sm transition-colors">
    <Icon name="chevron-left" class="h-4 w-4" />
    {m.common_users()}
  </a>

  <UserAccountHeader {detail} />

  {#if v2}
    <div class="mt-7">
      <UserAlerts {detail} />
    </div>
    <div class="mt-4 mb-8 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <OverviewFigure
        compact
        value={user.online
          ? m.common_online()
          : user.lastActiveAt
            ? formatRelative(user.lastActiveAt)
            : m.admin_users_never_logged_in()}
        label={m.admin_user_last_active()} />
      <OverviewFigure
        compact
        value={formatDate(user.createdAt, DATE_MEDIUM_OPTIONS)}
        label={m.admin_user_joined()} />
      <OverviewFigure
        compact
        href={tabHref("library")}
        value={formatNumber(libraryTotal)}
        label={m.admin_user_works_tracked()} />
      <OverviewFigure
        compact
        href={detail.imports.length
          ? `/app/admin/imports?account=${user.id}`
          : undefined}
        value={formatNumber(detail.imports.length)}
        label={m.admin_user_imports()}
        tone={failedImports ? "danger" : "plain"}
        hint={failedImports
          ? m.admin_user_imports_failed({ count: failedImports })
          : detail.imports.length
            ? m.admin_user_import_all_done()
            : undefined} />
      {#if appConfig.gamificationEnabled}
        <div class="max-lg:col-span-2">
          <OverviewFigure
            compact
            value={formatNumber(user.xp)}
            label={m.admin_users_xp()}
            hint={m.admin_user_level({
              level: formatNumber(levelForXp(user.xp)),
            })} />
        </div>
      {/if}
    </div>

    <Tabs
      class="mb-8"
      idPrefix="user"
      {tabs}
      current={tab}
      onSelect={changeTab}
      label={m.admin_user_sections()} />
    <TabPanels current={tab} idPrefix="user">
      {#if tab === "account"}
        <UserIdentitySection {detail} />
        <h3 class="mt-10 mb-1 text-lg font-semibold">{m.common_actions()}</h3>
        <UserSensitiveSection {detail} />
      {:else if tab === "library"}
        <UserLibrarySection {detail} />
      {:else if tab === "security"}
        <UserSecuritySection {detail} />
      {:else if tab === "preferences"}
        <UserPreferencesSection {detail} />
      {:else}
        <!-- One grid for both, so that a short panel leaves no hole. -->
        <div class="{PANELS} [&>div]:contents">
          <UserSocialSection {detail} />
          <UserModerationSection {detail} />
        </div>
      {/if}
    </TabPanels>
  {:else}
    <dl class="my-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      <div class="card px-3 py-2.5">
        <dt class="text-dim text-xs">{m.admin_user_last_active()}</dt>
        <dd
          class="font-display text-lg font-bold {user.online
            ? 'text-success'
            : ''}">
          {user.online
            ? m.common_online()
            : user.lastActiveAt
              ? formatRelative(user.lastActiveAt)
              : m.admin_users_never_logged_in()}
        </dd>
      </div>
      <div class="card px-3 py-2.5">
        <dt class="text-dim text-xs">{m.admin_user_joined()}</dt>
        <dd class="font-display text-lg font-bold">
          {formatDate(user.createdAt)}
        </dd>
      </div>
      <div class="card px-3 py-2.5">
        <dt class="text-dim text-xs">{m.common_library()}</dt>
        <dd class="font-display text-lg font-bold">
          {libraryTotal === 1
            ? m.common_item_count_one({ count: libraryTotal })
            : m.common_item_count_many({ count: formatNumber(libraryTotal) })}
        </dd>
      </div>
      <div class="card px-3 py-2.5">
        <dt class="text-dim text-xs">{m.admin_user_imports()}</dt>
        <dd class="font-display text-lg font-bold">
          {detail.imports.length}
          {#if failedImports}
            <span class="text-danger text-xs font-semibold">
              {m.admin_user_imports_failed({ count: failedImports })}
            </span>
          {/if}
        </dd>
      </div>
      {#if appConfig.gamificationEnabled}
        <div class="card px-3 py-2.5">
          <dt class="text-dim text-xs">{m.admin_users_xp()}</dt>
          <dd class="font-display timecode text-lg font-bold">
            {formatNumber(user.xp)}
          </dd>
        </div>
      {/if}
    </dl>

    <div class="grid items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav
        aria-label={m.admin_user_sections()}
        class="bg-bg border-border sticky top-[env(safe-area-inset-top,0px)] z-10 -mx-4 flex gap-1 overflow-x-auto border-b px-4 py-2 lg:top-4 lg:mx-0 lg:flex-col lg:border-0 lg:p-0">
        {#each SECTIONS as s (s.id)}
          <a
            href="#{s.id}"
            aria-current={activeSection === s.id ? "true" : undefined}
            class="text-dim hover:bg-surface-2 hover:text-fg aria-[current=true]:bg-accent/10 aria-[current=true]:text-accent rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors">
            {s.label}
          </a>
        {/each}
      </nav>

      <div class="flex min-w-0 flex-col gap-8">
        <section id="account" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.common_account())}
          <UserIdentitySection {detail} />
        </section>

        <section id="library" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.common_library())}
          <UserLibrarySection {detail} />
        </section>

        <section id="security" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.common_security())}
          <UserSecuritySection {detail} />
        </section>

        <section id="preferences" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.admin_user_section_preferences())}
          <UserPreferencesSection {detail} />
        </section>

        <section id="social" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.common_social())}
          <UserSocialSection {detail} />
        </section>

        <section id="moderation" class="scroll-mt-20" use:observeSection>
          {@render sectionTitle(m.admin_user_section_moderation())}
          <UserModerationSection {detail} />
        </section>

        <section
          id="sensitive"
          class="border-danger/40 bg-danger/5 scroll-mt-20 rounded-xl border p-4"
          use:observeSection>
          <h2
            class="text-danger font-display mb-3 flex items-center gap-3 text-lg font-bold">
            {m.admin_users_sensitive_area()}
            <span class="bg-danger/40 h-px flex-1"></span>
          </h2>
          <UserSensitiveSection {detail} />
        </section>
      </div>
    </div>
  {/if}
</div>
