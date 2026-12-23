import { ownershipSourceLabel } from "#lib/constants/ownership-sources.js";
import { m } from "#lib/paraglide/messages.js";
import type { SelectOption } from "#lib/types/select-option.js";

/** How the viewer has the work, in one line: "Physical, lent to Alice". */
export function trackingFacts(
  entry: {
    ownershipStatus: string;
    ownershipSource: string | null;
    lentOut: boolean;
    loanPerson: string | null;
  },
  options: SelectOption[],
  /** Anything else the domain records, e.g. a game's platform. */
  ...others: (string | null | undefined)[]
): string {
  const { ownershipStatus: status, ownershipSource, loanPerson } = entry;
  const person = loanPerson
    ? (entry.lentOut ? m.tracking_lent_to : m.tracking_borrowed_from)({
        name: loanPerson,
      })
    : entry.lentOut
      ? m.tracking_lent()
      : null;

  return [
    // A physical copy's source is its format: "Vinyl" says it is physical.
    status === "NONE" || (status === "PHYSICAL" && ownershipSource)
      ? null
      : options.find((option) => option.value === status)?.label,
    ownershipSource && ownershipSourceLabel(ownershipSource),
    person,
    ...others,
  ]
    .filter(Boolean)
    .join(", ");
}
