<script lang="ts">
  import { type SelectOption } from "#lib/types/select-option.js";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import AnnouncementTab from "./components/AnnouncementTab.svelte";
  import EmailTab from "./components/EmailTab.svelte";
  import PushTab from "./components/PushTab.svelte";

  type Tab = "email" | "push" | "announcement";
  const tabs = [
    { value: "email", label: m.common_email() },
    { value: "push", label: m.admin_communications_push() },
    {
      value: "announcement",
      label: m.admin_communications_announcement(),
      isNew: isFeatureNew("admin-announcement"),
    },
  ] satisfies (SelectOption<Tab> & { isNew?: boolean })[];
  const TABS: readonly Tab[] = ["email", "push", "announcement"];
  const tab = $derived<Tab>(
    TABS.find((value) => value === page.url.searchParams.get("tab")) ?? "email",
  );

  function changeTab(next: Tab) {
    void goto(
      withSearchParams(page.url, { tab: next === "email" ? null : next }),
      {
        reset: false,
      },
    );
  }
</script>

<div>
  <PageHeader
    icon="mail"
    title={m.settings_section_communications()}
    back="/app/admin" />

  <Tabs
    swipe={false}
    class="mb-6"
    label={m.settings_section_communications()}
    idPrefix="communications"
    {tabs}
    current={tab}
    onSelect={changeTab} />

  <TabPanels current={tab} idPrefix="communications">
    {#if tab === "email"}
      <EmailTab />
    {:else if tab === "push"}
      <PushTab />
    {:else}
      <AnnouncementTab />
    {/if}
  </TabPanels>
</div>
