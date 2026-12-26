<script lang="ts">
  import { slide } from "svelte/transition";

  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "../ui/Icon.svelte";
  import { returnLoan, type EntryLoan, type EntryLoanPatch } from "./loan";
  import LoanEditor from "./LoanEditor.svelte";

  // Under the ownership menu. A PHYSICAL copy is lent with a button, and
  // comes back with another. A BORROWED entry alone only says the work was
  // borrowed: "Add details" asks who from and since when, and once either is
  // given the borrowing runs until "I gave it back". Private notes — friends
  // are only suggested by name, never told.
  let {
    status,
    loan,
    onChange,
  }: {
    status: string;
    loan: EntryLoan;
    onChange: (patch: EntryLoanPatch) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const borrowed = $derived(status === "BORROWED");
  const physical = $derived(status === "PHYSICAL");
  // Details asked for on a borrowed entry with no borrowing yet: nothing is
  // saved until a field is filled.
  let addingDetails = $state(false);
  const showFields = $derived(
    (loan.loanActive && (physical || borrowed)) || (borrowed && addingDetails),
  );

  function giveBack() {
    addingDetails = false;
    returnLoan(onChange);
  }
</script>

{#if physical || borrowed}
  <div class="flex flex-col gap-2.5">
    {#if physical && !loan.lentOut}
      <button
        type="button"
        class="btn btn-ghost btn-sm self-start"
        onclick={() => onChange({ lentOut: true })}>
        <Icon name="share" class="h-4 w-4" />
        {m.ownership_lend()}
      </button>
    {:else if borrowed && !showFields}
      <button
        type="button"
        class="btn btn-ghost btn-sm self-start"
        onclick={() => (addingDetails = true)}>
        <Icon name="plus" class="h-4 w-4" />
        {m.ownership_loan_add_details()}
      </button>
    {/if}

    {#if showFields}
      <div
        transition:slide={{ duration: reduced ? 0 : 200 }}
        class="grid gap-2.5 border-l-2 pl-3 sm:grid-cols-2 {borrowed
          ? loan.loanActive
            ? 'border-warning'
            : 'border-border'
          : 'border-accent'}">
        <LoanEditor {borrowed} {loan} {onChange} />
        {#if loan.loanActive}
          <button
            type="button"
            class="btn btn-ghost btn-sm self-start sm:col-span-2 {borrowed
              ? 'text-warning'
              : 'text-accent'}"
            onclick={giveBack}>
            <Icon name={borrowed ? "reply" : "check"} class="h-4 w-4" />
            {borrowed
              ? m.ownership_borrowed_given_back()
              : m.ownership_lent_returned()}
          </button>
        {/if}
      </div>
    {/if}
  </div>
{/if}
