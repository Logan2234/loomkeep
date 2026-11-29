import type { StatsDomain } from "@loomkeep/shared/contracts";
import { StatusBucketCountResponseDto } from "./status-bucket-count-response.dto";

export class DomainStatusBreakdownResponseDto {
  domain!: StatsDomain;
  total!: number;
  favorites!: number;
  byStatus!: StatusBucketCountResponseDto[];
}
