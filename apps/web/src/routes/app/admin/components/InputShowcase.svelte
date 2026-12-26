<script lang="ts">
  import PasswordRequirements from "#lib/auth/PasswordRequirements.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import AnimatedNumberInput from "#lib/ui/AnimatedNumberInput.svelte";
  import ModalFormActions from "#lib/ui/ModalFormActions.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let { part }: { part: "tabs" | "numbers" | "password" | "actions" } =
    $props();

  type TabValue = "MEDIA" | "GAMES" | "BOOKS" | "MUSIC";

  let view = $state("grid");
  let tab = $state<TabValue>("MEDIA");
  let filter = $state<TabValue>("MEDIA");
  let minutes = $state(5);
  let optional = $state(0);
  const tabs = (["MEDIA", "GAMES", "BOOKS", "MUSIC"] as const).map(
    (domain) => ({
      value: domain,
      label: DOMAINS[domain].label,
      icon: DOMAINS[domain].icon,
      count: domain === "GAMES" ? 3 : undefined,
      isNew: domain === "BOOKS",
      disabled: domain === "MUSIC",
    }),
  );
</script>

{#if part === "tabs"}
  <div class="flex flex-col gap-6">
    <Tabs
      {tabs}
      current={tab}
      onSelect={(value) => (tab = value)}
      label={m.common_details()}
      idPrefix="catalogue-tabs"
      swipe={false} />
    <TabPanels current={tab} idPrefix="catalogue-tabs">
      <p class="text-dim text-sm">{m.admin_components_body_sample()}</p>
    </TabPanels>
    <Tabs
      {tabs}
      current={filter}
      onSelect={(value) => (filter = value)}
      label={m.common_filters()}
      pills
      swipe={false} />
    <SegmentedControl
      label={m.admin_components_segment_compact()}
      options={[
        {
          value: "grid",
          label: m.admin_components_segment_compact(),
          icon: "grid",
        },
        {
          value: "table",
          label: m.admin_components_segment_comfortable(),
          icon: "table",
        },
        {
          value: "wall",
          label: m.common_unavailable(),
          icon: "wall",
          disabled: true,
        },
      ]}
      value={view}
      onChange={(value) => (view = value)} />
  </div>
{:else if part === "numbers"}
  <div class="grid max-w-md grid-cols-3 items-center gap-6">
    <AnimatedNumberInput
      bind:value={minutes}
      label={m.admin_components_field_value()}
      min={0}
      max={59}
      digits={2} />
    <AnimatedNumberInput
      bind:value={optional}
      label={m.common_unavailable()}
      min={0}
      optional />
    <AnimatedNumberInput
      value={12}
      label={m.admin_components_field_disabled()}
      min={0}
      disabled />
  </div>
{:else if part === "password"}
  <div class="grid max-w-md gap-4">
    {#each ["", "Loomkeep", "Loomkeep-2026"] as value (value)}
      <PasswordRequirements {value} />
    {/each}
  </div>
{:else}
  <div class="flex flex-wrap items-end gap-6">
    <ModalFormActions
      label={m.common_save()}
      busy={false}
      oncancel={() => {}} />
    <ModalFormActions label={m.common_save()} busy oncancel={() => {}} />
    <ModalFormActions
      label={m.common_delete()}
      busy={false}
      danger
      oncancel={() => {}} />
  </div>
{/if}
