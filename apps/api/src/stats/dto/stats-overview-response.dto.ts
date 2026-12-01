import type {
  PossessionBreakdownDto,
  StatsDomain,
} from "@loomkeep/shared/contracts";
import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import { DecadeBucketResponseDto } from "./decade-bucket-response.dto";
import { DomainStatusBreakdownResponseDto } from "./domain-status-breakdown-response.dto";
import {
  InsufficientPossessionBreakdownResponseDto,
  SufficientPossessionBreakdownResponseDto,
} from "./possession-breakdown-response.dto";
import { RatingBucketResponseDto } from "./rating-bucket-response.dto";

@ApiExtraModels(
  SufficientPossessionBreakdownResponseDto,
  InsufficientPossessionBreakdownResponseDto,
)
/**
 * The cross-domain (or single-domain, when filtered) all-time overview shown
 * at the top of /stats. `breakdowns` holds one entry per domain in scope —
 * one when filtered to a domain, several when "ALL" — so the front can
 * render either a domain-split or a status-funnel from the same data
 * (see DomainStatusBreakdownDto).
 */
export class StatsOverviewResponseDto {
  domain!: "ALL" | StatsDomain;
  breakdowns!: DomainStatusBreakdownResponseDto[];
  total!: number;
  favorites!: number;

  /** DONE / total, 0 when total is 0. */
  completionRate!: number;

  /** DROPPED / total, 0 when total is 0. */
  abandonRate!: number;
  ratedCount!: number;

  /** ratedCount / total, 0 when total is 0. */
  ratingRate!: number;
  averageRating!: number | null;

  /** Always 10 buckets (1..10), zero-filled — a stable histogram axis. */
  ratingDistribution!: RatingBucketResponseDto[];

  /** Ascending, only decades with at least one release date. */
  decades!: DecadeBucketResponseDto[];

  @ApiProperty({
    oneOf: [
      { $ref: getSchemaPath(SufficientPossessionBreakdownResponseDto) },
      { $ref: getSchemaPath(InsufficientPossessionBreakdownResponseDto) },
    ],
  })
  possession!: PossessionBreakdownDto;
}
