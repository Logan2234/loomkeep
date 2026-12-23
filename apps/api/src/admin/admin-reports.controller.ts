import { type PagedResult } from "@loomkeep/shared/contracts";
import { ReportStatus } from "@loomkeep/shared/enums";
import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { ModerationReasonBody } from "../reports/dto/moderation-reason.dto";
import { ProfileMeasuresBody } from "../reports/dto/profile-measures.dto";
import { ReportPendingCountResponseDto } from "../reports/dto/report-pending-count-response.dto";
import { ReportResponseDto } from "../reports/dto/report-response.dto";
import { ResolveReportBody } from "../reports/dto/resolve-report.dto";
import { ReportService } from "../reports/report.service";
import { AdminSocialStatsService } from "./admin-social-stats.service";
import { AdminReportsSummaryResponseDto } from "./dto/admin-reports-summary-response.dto";
import { ModerationActionService } from "./moderation-action.service";

const STATUSES = Object.values(ReportStatus);

/** The moderation queue fed by the "signaler" buttons. */
@AdminOnly()
@Controller("admin/reports")
export class AdminReportsController {
  constructor(
    private readonly reports: ReportService,
    private readonly actions: ModerationActionService,
    private readonly stats: AdminSocialStatsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: PagedResponseDto(ReportResponseDto) })
  list(
    @Query("status") status?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("reporterId") reporterId?: string,
  ): Promise<PagedResult<ReportResponseDto>> {
    const parsed = parsePageQuery(page, limit, DEFAULT_PAGE_SIZE);
    return this.reports.list(
      STATUSES.includes(status as ReportStatus)
        ? (status as ReportStatus)
        : undefined,
      parsed,
      reporterId,
    );
  }

  /**
   * Page-header figures over the whole queue, not the current page on screen.
   * Shares the /admin/stats moderation helpers so the two pages can't disagree
   * on the same numbers.
   */
  @Get("summary")
  @ApiOkResponse({ type: AdminReportsSummaryResponseDto })
  summary(): Promise<AdminReportsSummaryResponseDto> {
    return this.stats.reportQueueSummary();
  }

  @Get("pending-count")
  @ApiOkResponse({ type: ReportPendingCountResponseDto })
  async pendingCount(): Promise<ReportPendingCountResponseDto> {
    return { count: await this.reports.pendingCount() };
  }

  @Post(":id/resolve")
  resolve(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: ResolveReportBody,
  ): Promise<void> {
    return this.reports.resolve(user.sub, id, body.status);
  }

  /**
   * Removes the reported content itself (comment tombstone, message or review
   * deletion), with its author's DSA art. 17 notice.
   */
  @Post(":id/take-down")
  takeDown(
    @CurrentUser() admin: JwtPayload,
    @Param("id") id: string,
    @Body() body: ModerationReasonBody,
  ): Promise<void> {
    return this.actions.takeDown(admin.sub, id, body);
  }

  /** Deletes a reported list for everyone, its editors included. */
  @Post(":id/list-removal")
  removeList(
    @CurrentUser() admin: JwtPayload,
    @Param("id") id: string,
    @Body() body: ModerationReasonBody,
  ): Promise<void> {
    return this.actions.removeList(admin.sub, id, body);
  }

  /** Records the decision for a reported list the admin already edited from its own page. */
  @Post(":id/list-edited")
  recordListEdit(
    @CurrentUser() admin: JwtPayload,
    @Param("id") id: string,
    @Body() body: ModerationReasonBody,
  ): Promise<void> {
    return this.actions.recordListEdit(admin.sub, id, body);
  }

  /** Any combination of photo, bio, display name and suspension on a reported profile. */
  @Post(":id/profile-measures")
  takeProfileMeasures(
    @CurrentUser() admin: JwtPayload,
    @Param("id") id: string,
    @Body() body: ProfileMeasuresBody,
  ): Promise<void> {
    return this.actions.takeProfileMeasures(admin.sub, id, body);
  }
}
