import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { searchCreators } from "#lib/api/search.js";
import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
import { parseCreatorQuery } from "./creator-search";

const MIN_LENGTH = 2;

/**
 * The people, studios and franchises matching a search field, every domain
 * at once: a tab filters them, so changing tab asks nothing new. Call it
 * while a component initialises.
 */
export function createCreatorSearch(
  query: () => string,
  enabled: () => boolean,
) {
  let searched = $state({ people: false, text: "" });
  const debounced = debounce(
    (value: { people: boolean; text: string }) => (searched = value),
    SEARCH_DEBOUNCE_MS,
  );
  $effect(() => debounced.call(parseCreatorQuery(query())));

  const scope = $derived(searched.people ? "people" : "all");
  const creatorsQuery = createApiQuery(() => ({
    key: keys.search.creators(searched.text, scope),
    fetch: () => searchCreators(searched.text, scope),
    enabled: enabled() && searched.text.length >= MIN_LENGTH,
  }));

  return {
    /** The answer for the query as typed now, not a previous one. */
    get hits() {
      const typed = parseCreatorQuery(query());
      return typed.text === searched.text && typed.people === searched.people
        ? creatorsQuery.data?.items
        : undefined;
    },
    get loading() {
      return creatorsQuery.loading;
    },
  };
}
