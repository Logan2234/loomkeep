import { JobRunResponseDto } from "./job-run-response.dto";

/**
 * One background job the admin can inspect/trigger, with its recent runs.
 *
 * Labels are derived from `key` by the web. Execution times and the effective
 * scheduler time zone come from the server.
 */
export class JobResponseDto {
  key!: string;
  runningSince!: string | null;
  timeZone!: string | null;
  nextRunAt!: string | null;

  /** First scheduled slot without a recorded run; null while running or on time. */
  overdueSince!: string | null;

  /** Most recent runs first. */
  runs!: JobRunResponseDto[];
}

export class JobListResponseResponseDto {
  jobs!: JobResponseDto[];
}
