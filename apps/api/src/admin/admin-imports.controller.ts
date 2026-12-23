import { type PagedResult } from "@loomkeep/shared/contracts";
import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { AdminImportsService } from "./admin-imports.service";
import {
  AdminImportDetailResponseDto,
  AdminImportRunResponseDto,
} from "./dto/admin-import-run-response.dto";
import { AdminImportSummaryResponseDto } from "./dto/admin-import-summary-response.dto";

/** Audit log of committed imports and live analyses, across every account. */
@AdminOnly()
@Controller("admin/imports")
export class AdminImportsController {
  constructor(private readonly adminImports: AdminImportsService) {}

  /** Page-header figures over the whole log, whatever the list's filters. */
  @Get("summary")
  @ApiOkResponse({ type: AdminImportSummaryResponseDto })
  getImportSummary(): Promise<AdminImportSummaryResponseDto> {
    return this.adminImports.summary();
  }

  /** Running analyses and commits first, then finished imports. */
  @Get()
  @ApiOkResponse({ type: PagedResponseDto(AdminImportRunResponseDto) })
  listImportRuns(
    @Query("source") source?: string,
    @Query("status") status?: string,
    @Query("userId") userId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ): Promise<PagedResult<AdminImportRunResponseDto>> {
    return this.adminImports.list(
      { source, status, userId, from, to },
      parsePageQuery(page, limit, DEFAULT_PAGE_SIZE),
    );
  }

  @Get(":id")
  @ApiOkResponse({ type: AdminImportDetailResponseDto })
  importDetail(@Param("id") id: string): Promise<AdminImportDetailResponseDto> {
    return this.adminImports.detail(id);
  }
}
