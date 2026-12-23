import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { Public } from "../auth/decorators/public.decorator";
import { PublicStatsSummaryResponseDto } from "./dto/public-stats-summary-response.dto";
import { PublicStatsGuard } from "./public-stats.guard";
import { PublicStatsService } from "./public-stats.service";
import type { PublicStatsSummaryDto } from "./public-stats.types";

/**
 * Minimal, cheap endpoint for the Homepage dashboard widget (polled every
 * ~10s) — deliberately not reusing AdminStatsController's getStats() (full
 * cohorts/retention computation) just to surface one count.
 */
@Public()
@UseGuards(PublicStatsGuard)
@Controller("public-stats")
export class PublicStatsController {
  constructor(private readonly stats: PublicStatsService) {}

  @Get("summary")
  @ApiOkResponse({ type: PublicStatsSummaryResponseDto })
  getSummary(): Promise<PublicStatsSummaryDto> {
    return this.stats.summary();
  }
}
