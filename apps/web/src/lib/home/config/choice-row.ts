import type { SelectOption } from "#lib/types/select-option.js";

/** A line of ChoiceRows. */
export interface Row<T extends string> extends SelectOption<T> {
  hint?: string;
}
