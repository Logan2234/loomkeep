import type { PagedResult } from "@loomkeep/shared/contracts";
import { SecurityEventType } from "@loomkeep/shared/enums";
import { Controller, Get, Query } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { parsePageQuery } from "../common/pagination.util";
import { AdminSecuritySummaryResponseDto } from "../security/dto/admin-security-summary-response.dto";
import { SecurityEventResponseDto } from "../security/dto/security-event-response.dto";
import {
  SECURITY_EVENT_PAGE_SIZE,
  SecurityEventService,
} from "../security/security-event.service";

const SECURITY_EVENT_TYPES = Object.values(SecurityEventType);

/** Sensitive account actions log (registration, deletion, credential changes, failed logins). */
@AdminOnly()
@Controller("admin")
export class AdminSecurityController {
  constructor(private readonly securityEvents: SecurityEventService) {}

  /** Failed-login pressure over 24 h / 7 j / 30 j, for the page header. */
  @Get("security/summary")
  @ApiOkResponse({ type: AdminSecuritySummaryResponseDto })
  getSecuritySummary(): Promise<AdminSecuritySummaryResponseDto> {
    return this.securityEvents.summary();
  }

  /** Sensitive account actions, filterable by type/identifier and paginated. */
  @Get("security")
  @ApiOkResponse({ type: PagedResponseDto(SecurityEventResponseDto) })
  getSecurityEvents(
    @Query("type") type?: string,
    @Query("identifier") identifier?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<SecurityEventResponseDto>> {
    const parsed = parsePageQuery(page, limit, SECURITY_EVENT_PAGE_SIZE);
    return this.securityEvents.list({
      type: SECURITY_EVENT_TYPES.includes(type as SecurityEventType)
        ? (type as SecurityEventType)
        : undefined,
      identifier: identifier?.trim() || undefined,
      page: parsed,
    });
  }
}
