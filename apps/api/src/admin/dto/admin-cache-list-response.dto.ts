import { AdminCacheItemResponseDto } from "./admin-cache-item-response.dto";

export class AdminCacheListResultResponseDto {
  items!: AdminCacheItemResponseDto[];
  hasMore!: boolean;
  total?: number;

  /** How many items in this domain are past the 24h TTL — drives the "resync stale" action. */
  staleTotal!: number;

  /** How many items in this domain have zero references — drives the "delete orphans" action. */
  orphanTotal!: number;
}
