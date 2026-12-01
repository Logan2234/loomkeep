import type { StatsStatusBucket } from "@loomkeep/shared/contracts";

export class StatusBucketCountResponseDto {
  bucket!: StatsStatusBucket;
  count!: number;
}
