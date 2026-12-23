import { Injectable } from "@nestjs/common";
import type { AdvancedStatsSource } from "./advanced-stats.source";

/** Where ee/stats leaves itself at startup; empty in a build without it. */
@Injectable()
export class AdvancedStatsHolder {
  source: AdvancedStatsSource | null = null;
}
