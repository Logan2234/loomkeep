import type { Domain } from "@loomkeep/shared/enums";

export class AdminCacheItemResponseDto {
  id!: string;
  domain!: Domain;
  title!: string;
  coverUrl!: string | null;
  canonicalSource!: string;
  lastSyncedAt!: string;
  createdAt!: string;

  /** Distinct library/game/book/music entries pointing at this item, across every account. */
  referenceCount!: number;

  /** Past the 24h refresh TTL. */
  stale!: boolean;

  /**
   * MEDIA only: locales this item's title/overview/genres are cached in —
   * the base row's own locale first (always "en" today), then any
   * MediaItemTranslation rows. Empty for other domains, which cache one
   * language only.
   */
  cachedLocales!: string[];

  /** In-app path to this item's own page (e.g. `/app/media/series/1396`). */
  detailPath!: string;
}
