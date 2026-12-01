import type { TrendPeriod } from "@loomkeep/shared/contracts";
import { TrendPointResponseDto } from "./trend-point-response.dto";

/**
 * Reviews + comments created per bucket. A flat curve reveals when the social
 * surface went quiet. Re-queried by the card's own picker.
 */
export class AdminSocialActivityTrendResponseDto {
  period!: TrendPeriod;
  points!: TrendPointResponseDto[];

  /** Sum over the whole window. */
  total!: number;
}
