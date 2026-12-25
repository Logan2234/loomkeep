import { searchMembers } from "#lib/api/client.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
import { memberSearchText } from "./members.js";

/** The member search for a typed query, sent once typing pauses. */
export function createMemberSearch(query: () => string, enabled = () => true) {
  const typed = $derived(memberSearchText(query()));
  let sent = $state<string | null>(null);
  const debounced = debounce((next: string) => {
    sent = next;
  }, SEARCH_DEBOUNCE_MS);

  $effect(() => {
    const next = typed;

    if (next === null) {
      sent = null;
      return;
    }

    debounced.call(next);
    return debounced.cancel;
  });

  const results = createApiQuery(() => ({
    key: keys.social.memberSearch(sent ?? ""),
    fetch: () => searchMembers(sent!),
    enabled: sent !== null && enabled(),
    keepPreviousData: true,
  }));

  return {
    get typed() {
      return typed;
    },
    get members() {
      return sent === null ? null : (results.data ?? null);
    },
  };
}
