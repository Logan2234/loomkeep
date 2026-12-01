/** How the cache list is ordered. `stale` (default) surfaces the least-fresh first. */
export const ADMIN_CACHE_SORTS = ["stale", "recent", "title"] as const;

export type AdminCacheSort = (typeof ADMIN_CACHE_SORTS)[number];
