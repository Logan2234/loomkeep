import { SvelteSet } from "svelte/reactivity";

/**
 * Lists deleted or left from their own page, hidden everywhere while the undo
 * toast shows: that page is gone by then, the toast and this set are not.
 */
export const removedListIds = new SvelteSet<string>();
