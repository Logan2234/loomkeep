import { keys } from "#lib/api/keys.js";
import { getLibraryDomainCounts } from "#lib/api/library.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { isDomainEnabled } from "#lib/work/domain-availability.js";
import { STARTER_DOMAINS, type StarterDomain } from "@loomkeep/shared/catalog";

/** Past this many works, the library is filled: the deck steps aside. */
const FILLED = 20;

/** Whether the home should offer the starter deck. */
export function useStarterEntry() {
  const domains = $derived(STARTER_DOMAINS.filter(isDomainEnabled));
  const counts = createApiQuery(() => ({
    key: keys.library.domainCounts(),
    fetch: getLibraryDomainCounts,
    enabled: domains.length > 0,
  }));
  const tracked = $derived(
    counts.data
      ? domains.reduce((sum, d) => sum + (counts.data?.[d] ?? 0), 0)
      : null,
  );

  return {
    get offered() {
      return tracked !== null && tracked < FILLED;
    },
    /** Known one way or the other. */
    get settled() {
      return domains.length === 0 || tracked !== null || !!counts.error;
    },
    /** The one with the most works, null while the library is empty. */
    get fullestDomain() {
      const count = (domain: StarterDomain) => counts.data?.[domain] ?? 0;
      const [fullest] = domains
        .filter((domain) => count(domain) > 0)
        .sort((a, b) => count(b) - count(a));
      return fullest ?? null;
    },
    /** The one the deck opens on. */
    get domain() {
      return domains.at(0);
    },
  };
}
