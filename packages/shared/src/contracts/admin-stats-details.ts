import type { JobStatus } from "./admin-jobs";
/** Bucket granularity for the admin trend charts. */
export const TREND_PERIODS = ["day", "week", "month", "year"] as const;

export type TrendPeriod = (typeof TREND_PERIODS)[number];

export const ADMIN_IMPORT_STATUSES = [
  "RUNNING",
  "SUCCESS",
  "FAILURE",
] as const satisfies (JobStatus | "RUNNING")[];
export type AdminImportStatus = (typeof ADMIN_IMPORT_STATUSES)[number];
