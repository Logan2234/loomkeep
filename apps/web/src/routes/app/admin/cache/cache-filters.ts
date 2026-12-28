import { DOMAIN_IDS } from "#lib/constants/domains.js";
import { enumParam } from "#lib/shell/url-params.js";
import { type AdminCacheSort } from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";

/** A domain the instance closed stays while items of it remain to manage. */
export function cacheDomains(
  isOffered: (domain: Domain) => boolean,
  cached: { domain: Domain; items: number }[],
): Domain[] {
  return DOMAIN_IDS.filter(
    (id) =>
      isOffered(id) || cached.some((row) => row.domain === id && row.items > 0),
  );
}

export function parseCacheFilters(
  params: Pick<URLSearchParams, "get">,
  offered: Domain[],
): {
  domain: Domain;
  sort: AdminCacheSort;
  orphansOnly: boolean;
  search: string;
} {
  const domain = enumParam(
    params,
    "domain",
    offered,
    offered[0] ?? Domain.MEDIA,
  );
  const sort: AdminCacheSort = enumParam(
    params,
    "sort",
    ["recent", "title", "stale"] as const,
    "stale",
  );

  return {
    domain,
    sort,
    orphansOnly: params.get("orphans") === "1",
    search: params.get("q")?.trim() ?? "",
  };
}
