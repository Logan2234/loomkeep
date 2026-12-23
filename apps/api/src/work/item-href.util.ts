import type { WorkDomain } from "@loomkeep/shared/catalog";
import type { MediaType } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";
import { canonicalExternalId } from "../common/external-id.util";

interface CachedItem {
  canonicalSource: string;
  externalIds: readonly { source: string; externalId: string }[];
}

/** An item as its domain's table holds it: only a media carries a type. */
type ItemArgs =
  | [domain: "MEDIA", item: CachedItem & { type: MediaType }]
  | [domain: Exclude<WorkDomain, "MEDIA">, item: CachedItem];

/** App path of a cached item's page, by its canonical source id. */
export function itemHref(...[domain, item]: ItemArgs): string {
  const sourceId = canonicalExternalId(item, item.externalIds);
  return domain === "MEDIA"
    ? workPath({ domain, type: item.type, sourceId })
    : workPath({ domain, sourceId });
}

/** {@link itemHref}, or null for an item missing its canonical id: it has no page. */
export function itemHrefOrNull(...args: ItemArgs): string | null {
  const [, item] = args;
  return canonicalExternalId(item, item.externalIds) ? itemHref(...args) : null;
}
