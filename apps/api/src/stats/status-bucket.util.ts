import type { StatsStatusBucket } from "@loomkeep/shared/contracts";
import type { StatusBucketCountResponseDto } from "./dto/status-bucket-count-response.dto";

/** Counts already-bucketed statuses, omitting buckets with zero entries. */
export function countByBucket(
  buckets: StatsStatusBucket[],
): StatusBucketCountResponseDto[] {
  const counts = new Map<StatsStatusBucket, number>();

  for (const bucket of buckets) {
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }

  return [...counts.entries()].map(([bucket, count]) => ({ bucket, count }));
}
