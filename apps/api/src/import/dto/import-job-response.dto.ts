import { type ErrorCode } from "@loomkeep/shared/catalog";
import {
  type ImportJobStatus,
  IMPORT_JOB_STATUSES,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { ImportPlanResponseDto } from "./import-plan-response.dto";
import { ImportReportResponseDto } from "./import-report-response.dto";

export class ImportJobProgressResponseDto {
  done!: number;
  total!: number;
}

/** An async import job (analyze or commit), polled by the client. */
export class ImportJobResponseDto {
  id!: string;
  @ApiProperty({ enum: IMPORT_JOB_STATUSES })
  status!: ImportJobStatus;

  /** Items processed so far / total to process. */
  progress!: ImportJobProgressResponseDto;

  /** Populated once an analysis job completes (the plan to review). */
  plan!: ImportPlanResponseDto | null;

  /** Populated once a commit job completes. */
  report!: ImportReportResponseDto | null;

  /**
   * Stable error code, including failures of background work. The raw
   * failure text stays server-side (logs, import history): it can name
   * tables, columns or internal URLs.
   */
  errorCode?: ErrorCode | null;
}
