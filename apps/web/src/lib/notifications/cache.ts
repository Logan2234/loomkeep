import type { NotificationDto } from "#lib/api/generated/contracts.js";
import type { PagedResult } from "@loomkeep/shared/contracts";
import type { InfiniteData } from "@tanstack/svelte-query";

type Page = PagedResult<NotificationDto>;

/** What a notifications query caches: the bell's one page, or the history's pages. */
export type EntriesData = Page | InfiniteData<Page, number>;

/**
 * Rewrites every entry of a cached query (null drops it), so a change shows
 * at once on the bell and the page, before the server confirms it.
 */
export function mapEntries(
  data: EntriesData | undefined,
  fn: (entry: NotificationDto) => NotificationDto | null,
): EntriesData | undefined {
  if (!data) return data;
  const mapPage = (page: Page): Page => ({
    ...page,
    items: page.items.flatMap((entry) => fn(entry) ?? []),
  });
  return "pages" in data
    ? { ...data, pages: data.pages.map(mapPage) }
    : mapPage(data);
}

/** The entries a cached query holds, in order. */
export function entriesOf(data: EntriesData | undefined): NotificationDto[] {
  if (!data) return [];
  return "pages" in data
    ? data.pages.flatMap((page) => page.items)
    : data.items;
}
