import { m } from "#lib/paraglide/messages.js";
import { toast } from "#lib/ui/toast-store.svelte.js";

export interface EntryLoan {
  lentOut: boolean;
  loanPerson: string | null;
  loanSince: string | null;
  /** A loan runs: a PHYSICAL copy lent out, a BORROWED one with details. */
  loanActive: boolean;
}

export type EntryLoanPatch = Partial<
  Pick<EntryLoan, "lentOut" | "loanPerson" | "loanSince">
> & { loanReturned?: boolean };

/** The copy is back, or given back. */
export function returnLoan(onChange: (patch: EntryLoanPatch) => void): void {
  onChange({ loanReturned: true });
  toast.action(m.ownership_loan_returned_toast(), {
    label: m.common_undo(),
    onSelect: () => onChange({ loanReturned: false }),
  });
}
