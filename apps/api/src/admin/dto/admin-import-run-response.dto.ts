import type { AdminImportStatus } from "@loomkeep/shared/contracts";

import { ApiProperty } from "@nestjs/swagger";
import { ImportReportResponseDto } from "../../import/dto/import-report-response.dto";
import { ImportReportTileResponseDto } from "../../import/dto/import-report-tile-response.dto";

export class AdminImportRunResponseDto {
  id!: string;

  /** Null once the account has since been deleted. */
  userId!: string | null;

  /** The linked account's current email — null once the account is deleted. */
  identifier!: string | null;

  /** Import source id ("tvtime", "storygraph", "goodreads", "steam"). */
  sourceId!: string;
  @ApiProperty({ enum: ["RUNNING", "SUCCESS", "FAILURE"] })
  status!: AdminImportStatus;

  /** Present on an active in-memory import, before it is persisted. */
  @ApiProperty({ enum: ["analyze", "commit"], required: false })
  phase?: "analyze" | "commit";

  /** Items actually written, regardless of outcome. */
  itemCount!: number;

  /** Whether the commit wiped the domain's library first (destructive replace). */
  overwrite!: boolean;

  /** The committed report's figures; null on failure and on old runs. */
  tiles!: ImportReportTileResponseDto[] | null;

  /** Old runs only: their figures as text, from before tiles were kept. */
  summary!: string | null;

  /** Present only when `status` is "FAILURE". */
  error!: string | null;
  startedAt!: string;
  finishedAt!: string | null;
  progress?: { done: number; total: number };
}

export class ImportDetailItemResponseDto {
  title!: string;
  @ApiProperty({ enum: ["selected", "ignored", "unresolved"] })
  state!: "selected" | "ignored" | "unresolved";
}
export class ImportDetailsResponseDto {
  items!: ImportDetailItemResponseDto[];
  @ApiProperty({ type: ImportReportResponseDto, nullable: true })
  report!: ImportReportResponseDto | null;
}
export class AdminImportDetailResponseDto extends AdminImportRunResponseDto {
  details!: ImportDetailsResponseDto | null;
}
