<script lang="ts">
  import {
    returnLoan,
    type EntryLoan,
    type EntryLoanPatch,
  } from "#lib/library/loan.js";
  import LoanEditor from "#lib/library/LoanEditor.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { formatDate } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import TrackingRow from "./TrackingRow.svelte";

  // Who has the viewer's copy, or whose they have: only for a physical copy or
  // a borrowed one. The person and the date open under the row.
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
  const lendable = $derived(status === "PHYSICAL" && !loan.lentOut);
  let editing = $state(false);
  const showEditor = $derived(editing && (borrowed || loan.lentOut));

  const word = $derived.by(() => {
    if (!loan.loanSince) {
      return borrowed ? m.ownership_borrowed() : m.tracking_lent();
    }
    const thisYear = loan.loanSince.startsWith(`${new Date().getFullYear()}-`);
    const date = formatDate(loan.loanSince, {
      day: "numeric",
      month: "short",
      year: thisYear ? undefined : "numeric",
    });
    return borrowed
      ? m.tracking_borrowed_on({ date })
      : m.tracking_lent_on({ date });
  });

  function giveBack() {
    editing = false;
    returnLoan(onChange);
  }
</script>

{#if status === "PHYSICAL" || borrowed}
  <div class="ruled-row">
    {#if lendable}
      <TrackingRow
        class="w-full"
        icon="share"
        title={m.ownership_lend()}
        quiet
        chevron={false}
        onclick={() => {
          editing = true;
          onChange({ lentOut: true });
        }} />
    {:else}
      <div class="flex items-center gap-1">
        <TrackingRow
          icon={borrowed ? "reply" : "share"}
          iconClass={!loan.loanActive
            ? "text-dim"
            : borrowed
              ? "text-warning"
              : "text-accent"}
          title={loan.loanActive
            ? (loan.loanPerson ?? word)
            : m.ownership_loan_add_details()}
          detail={!loan.loanActive
            ? null
            : loan.loanPerson
              ? word
              : m.ownership_loan_add_details()}
          quiet={!loan.loanActive}
          chevron={false}
          aria-expanded={showEditor}
          onclick={() => (editing = !editing)} />
        {#if loan.loanActive}
          <button
            type="button"
            class="btn btn-ghost btn-sm mr-2 min-h-9 shrink-0 px-3"
            aria-label={borrowed
              ? m.ownership_borrowed_given_back()
              : m.ownership_lent_returned()}
            onclick={giveBack}>
            {m.tracking_loan_returned()}
          </button>
        {/if}
      </div>
    {/if}
    {#if showEditor}
      <div
        class="flex flex-col gap-3 px-3 pt-2 pb-3.5"
        transition:slide={{ duration: reduced ? 0 : 200 }}>
        <LoanEditor {borrowed} {loan} {onChange} />
      </div>
    {/if}
  </div>
{/if}
