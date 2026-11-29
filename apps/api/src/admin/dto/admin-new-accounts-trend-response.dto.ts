import type { TrendPeriod } from "@loomkeep/shared/contracts";
import { TrendPointResponseDto } from "./trend-point-response.dto";

/** New-account curve for one bucket size — re-queried by the card's own period picker. */
export class AdminNewAccountsTrendResponseDto {
  period!: TrendPeriod;
  points!: TrendPointResponseDto[];

  /** Accounts on the instance right now (all time, not just the window). */
  totalAccounts!: number;

  /** New accounts in the most recent bucket. */
  delta!: number;
}
