<script lang="ts">
  import { type SelectOption } from "#lib/types/select-option.js";

  import { ownershipSourceLabel } from "#lib/constants/ownership-sources.js";
  import { joinMeta } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "../ui/Dropdown.svelte";
  import Icon from "../ui/Icon.svelte";
  import LoanFields, {
    type EntryLoan,
    type EntryLoanPatch,
  } from "./LoanFields.svelte";
  import OwnershipMenuItems from "./OwnershipMenuItems.svelte";

  // Possession status (physique/numérique/abonnement…/emprunté) plus an
  // optional free-form detail (e.g. "Steam", "Netflix") for whichever statuses
  // the caller maps a preset list to — picked from one menu, the presets in a
  // submenu of their status.
  let {
    status,
    source,
    statusOptions,
    sourceOptionsByStatus,
    onChange,
    loan,
    onLoanChange,
  }: {
    status: string;
    source: string | null;
    statusOptions: SelectOption[];
    sourceOptionsByStatus: Record<string, string[]>;
    onChange: (status: string, source: string | null) => void;
    /** Who has it or lent it, shown under the menu when given. */
    loan?: EntryLoan;
    onLoanChange?: (patch: EntryLoanPatch) => void;
  } = $props();

  const current = $derived(
    joinMeta(
      statusOptions.find((option) => option.value === status)?.label ?? status,
      source && ownershipSourceLabel(source),
    ),
  );
</script>

<div class="flex flex-col gap-2">
  <span
    class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case tracking-[0.18em] uppercase">
    {m.ownership_title()}
  </span>
  <Dropdown placement="bottom-start" role="menu" class="min-w-52">
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class="border-border text-fg hover:border-accent inline-flex max-w-full items-center gap-1.5 self-start rounded-lg border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors"
        aria-label={`${m.ownership_title()} : ${current}`}
        aria-haspopup="menu"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle}>
        <span class="truncate">{current}</span>
        <Icon
          name="chevron-right"
          class="h-3.5 w-3.5 transition-transform {open
            ? 'rotate-270'
            : 'rotate-90'}" />
      </button>
    {/snippet}
    {#snippet children({ close })}
      <OwnershipMenuItems
        options={statusOptions}
        sourcesByStatus={sourceOptionsByStatus}
        {status}
        {source}
        onPick={(nextStatus, nextSource) => {
          close();
          onChange(nextStatus, nextSource);
        }} />
    {/snippet}
  </Dropdown>
  {#if loan && onLoanChange}
    <LoanFields {status} {loan} onChange={onLoanChange} />
  {/if}
</div>
