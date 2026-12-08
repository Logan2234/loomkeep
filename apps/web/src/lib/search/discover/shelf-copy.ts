import type { DiscoverShelf } from "#lib/api/client.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRegion } from "#lib/ui/format.js";

/** A discovery shelf's title and the line saying what it holds. */
export function shelfCopy(
  shelf: DiscoverShelf,
  region: string,
): { title: string; hint: string } {
  switch (shelf) {
    case "new":
      return {
        title: m.search_discover_new_title(),
        hint: m.search_discover_new_hint(),
      };
    case "popular":
      return {
        title: m.search_discover_popular_title(),
        hint: m.search_discover_popular_hint(),
      };
    case "cinema":
      return {
        title: m.search_discover_cinema_title(),
        hint: m.search_discover_cinema_hint({ region: formatRegion(region) }),
      };
    case "trending":
      return {
        title: m.search_discover_trending_title(),
        hint: m.search_discover_trending_hint(),
      };
  }
}
