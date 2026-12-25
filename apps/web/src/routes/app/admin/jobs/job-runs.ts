import type { JobDto } from "#lib/api/generated/contracts.js";

type Runs = JobDto["runs"];

export const jobDuration = (run: Runs[number]): number =>
  new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime();

/**
 * A task's figures, over the runs `GET /admin/jobs` ships in full (the last 50
 * kept), so not "since the beginning".
 */
export function summarizeRuns(runs: Runs) {
  if (runs.length === 0) return null;
  const failures = runs.filter((r) => r.status === "FAILURE").length;
  const totalMs = runs.reduce((sum, r) => sum + jobDuration(r), 0);
  return {
    failurePercent: Math.round((failures / runs.length) * 100),
    averageMs: Math.round(totalMs / runs.length),
    count: runs.length,
  };
}
