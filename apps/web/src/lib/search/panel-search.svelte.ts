import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
import { SvelteMap } from "svelte/reactivity";

/**
 * A catalogue's search panel. The query is owned by the page and shared across
 * the domains' panels. `limit` caps the results and leaves out the panel's own
 * empty state, for the library pages' preview, whose host renders it.
 */
export interface SearchPanelProps {
  query: string;
  limit?: number;
  /** The raw result count, as it changes. */
  onResults?: (count: number) => void;
  /** Once the search answered: how many results it found. */
  onSettled?: (count: number) => void;
}

/**
 * The text a panel fetches for: what's typed, debounced, and dropped at once
 * when the field empties. A key-based query discards a stale answer on its own
 * once the key moves on, so nothing guards against one here. Call it while a
 * component initialises.
 */
export function createSearchFilter(text: () => string) {
  let filter = $state("");
  const debounced = debounce((next: string) => {
    filter = next;
  }, SEARCH_DEBOUNCE_MS);

  $effect(() => {
    const next = text().trim();

    if (!next) {
      filter = "";
      return;
    }

    debounced.call(next);
    return debounced.cancel;
  });

  return {
    get value() {
      return filter;
    },
  };
}

/** Tells the host how many results show, and once the search answered. */
export function reportResults(
  state: () => Pick<SearchPanelProps, "onResults" | "onSettled"> & {
    count: number;
    filter: string;
    loading: boolean;
  },
) {
  $effect(() => {
    const { count, onResults } = state();
    onResults?.(count);
  });
  $effect(() => {
    const { count, filter, loading, onSettled } = state();
    if (filter && !loading) onSettled?.(count);
  });
}

type SourceDomain = "books" | "games" | "music" | "podcasts";

/**
 * The statuses of the works already in a library, by source id, so a result
 * can be flagged instead of added again. A failed load only costs that flag:
 * it isn't surfaced.
 */
export function createTrackedStatuses<E extends { status: string }>(
  domain: SourceDomain,
  fetchEntries: () => Promise<E[]>,
  sourceIdOf: (entry: E) => string,
) {
  const query = createApiQuery(() => ({
    key: keys[domain].tracked(),
    fetch: fetchEntries,
  }));
  const statuses = $derived(
    new SvelteMap<string, E["status"]>(
      (query.data ?? []).map((entry) => [sourceIdOf(entry), entry.status]),
    ),
  );
  return {
    get: (sourceId: string) => statuses.get(sourceId),
  };
}
