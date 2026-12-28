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

  const runningImport = $derived(
    detail.imports.some((run) => run.status === "RUNNING"),
  );

  // One part at a time, kept in the address.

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
</script>

<div class="pb-10">
  <a
    href="/app/admin/users"
    class="text-dim hover:text-fg mb-3 inline-flex items-center gap-1 text-sm transition-colors">
    <Icon name="chevron-left" class="h-4 w-4" />
    {m.common_users()}
  </a>

  <UserAccountHeader {detail} />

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
        : runningImport
          ? m.admin_jobs_running()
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
</div>
