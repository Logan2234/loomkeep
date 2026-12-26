<script lang="ts">
  import { ownershipSourceLabel } from "#lib/constants/ownership-sources.js";
  import OwnershipMenuItems from "#lib/library/OwnershipMenuItems.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import TrackingRow from "./TrackingRow.svelte";

  // How the viewer has the work: its format or its service, then the way.
  let {
    status,
    source,
    options,
    sourcesByStatus,
    onChange,
  }: {
    status: string;
    source: string | null;
    options: SelectOption[];
    sourcesByStatus: Record<string, string[]>;
    onChange: (status: string, source: string | null) => void;
  } = $props();

  const way = $derived(
    options.find((option) => option.value === status)?.label ?? status,
  );
  const none = $derived(status === "NONE");
</script>

<div class="ruled-row">
  <Dropdown placement="bottom-start" role="menu" class="min-w-60">
    {#snippet trigger({ open, toggle, onkeydown })}
      <TrackingRow
        class="w-full"
        icon="archive"
        title={none
          ? m.tracking_add_ownership()
          : source
            ? ownershipSourceLabel(source)
            : way}
        detail={!none && source ? way : null}
        quiet={none}
        aria-haspopup="menu"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle} />
    {/snippet}
    {#snippet children({ close })}
      <OwnershipMenuItems
        {options}
        {sourcesByStatus}
        {status}
        {source}
        onPick={(nextStatus, nextSource) => {
          close();
          onChange(nextStatus, nextSource);
        }} />
    {/snippet}
  </Dropdown>
</div>
