import type { JobStatus } from "@loomkeep/shared/contracts";

export class JobRunResponseDto {
  id!: string;
  jobKey!: string;
  startedAt!: string;
  finishedAt!: string;
  status!: JobStatus;

  /** Short human outcome, e.g. "3 notification(s) créée(s)". */
  summary!: string | null;

  /** Present only when `status` is "FAILURE". */
  error!: string | null;
}
