import type { StatsDomain } from "@loomkeep/shared/contracts";
import { TrendPointResponseDto } from "./trend-point-response.dto";

export class AdminCacheDomainRowResponseDto {
  domain!: StatsDomain;

  /** Cached items for that domain. */
  items!: number;

  /**
   * Share (0-100) of items past the 24h refresh TTL, or null when the domain
   * has no periodic refresh at all (games/books/music have no cron yet, so
   * "stale" would be meaningless there).
   */
  stalePercent!: number | null;

  /** Cumulative item count over a fixed 12-week window. */
  growth!: TrendPointResponseDto[];
}

/** A cached work ranked by how many library entries reference it. */
export class AdminPopularWorkResponseDto {
  domain!: StatsDomain;
  title!: string;
  entries!: number;
}

export class AdminCatalogueSectionResponseDto {
  generatedAt!: string;
  byDomain!: AdminCacheDomainRowResponseDto[];

  /** Single mixed ranking across every domain, descending. */
  popular!: AdminPopularWorkResponseDto[];

  /** Share (0-100) of cached items referenced by at least 2 accounts, all domains. */
  sharedPercent!: number;

  /** Cached items no library entry references, all domains. */
  orphanCount!: number;
}
