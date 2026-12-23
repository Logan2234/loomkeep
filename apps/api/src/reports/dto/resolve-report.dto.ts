import { type ReportResolution } from "@loomkeep/shared/contracts";
import { IsIn } from "class-validator";

const REPORT_RESOLUTIONS = ["RESOLVED", "DISMISSED"] as const;

export class ResolveReportBody {
  @IsIn(REPORT_RESOLUTIONS)
  status!: ReportResolution;
}
