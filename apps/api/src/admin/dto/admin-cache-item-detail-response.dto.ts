import type { Domain } from "@loomkeep/shared/enums";

export class AdminCacheExternalIdResponseDto {
  source!: string;
  externalId!: string;
}

export class AdminCacheSeasonResponseDto {
  number!: number;
  title!: string | null;
  episodeCount!: number;
}

/**
 * Full detail of one cached item, shown in the admin cache drawer. Deliberately
 * light on catalogue metadata (overview, genres…) — that lives on the item's own
 * Loomkeep page, linked via `detailPath`; the drawer focuses on cache state.
 */
export class AdminCacheItemDetailResponseDto {
  id!: string;
  domain!: Domain;
  title!: string;
  coverUrl!: string | null;
  canonicalSource!: string;
  lastSyncedAt!: string;
  createdAt!: string;
  referenceCount!: number;
  stale!: boolean;
  cachedLocales!: string[];

  /** When the DB row itself last changed (distinct from `lastSyncedAt`). */
  updatedAt!: string;
  externalIds!: AdminCacheExternalIdResponseDto[];

  /** MEDIA only: seasons with their episode counts. Empty for other domains. */
  seasons!: AdminCacheSeasonResponseDto[];

  /** In-app path to this item's public Loomkeep page (e.g. `/app/media/series/1396`). */
  detailPath!: string;
}
