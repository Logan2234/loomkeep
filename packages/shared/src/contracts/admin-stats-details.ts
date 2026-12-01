import type { JobStatus } from "./admin-jobs";
/** Bucket granularity for the admin trend charts. */
export const TREND_PERIODS = ["day", "week", "month", "year"] as const;

export type TrendPeriod = (typeof TREND_PERIODS)[number];

export type AdminImportStatus = JobStatus | "RUNNING";
