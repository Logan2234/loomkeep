import type { ReportStatus } from "../enums";

export const REPORT_REASON_MAX_LENGTH = 500;
export const REPORT_RESOLUTIONS = ["RESOLVED", "DISMISSED"] as const;
export type ReportResolution = Exclude<ReportStatus, "PENDING">;
