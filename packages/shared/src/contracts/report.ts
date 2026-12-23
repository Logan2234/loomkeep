import type { ReportStatus } from "../enums";

export const REPORT_REASON_MAX_LENGTH = 500;
export type ReportResolution = Exclude<ReportStatus, "PENDING">;
