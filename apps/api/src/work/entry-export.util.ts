import { utcDateKey } from "../common/date.util";

/** A date cell of a CSV export: `YYYY-MM-DD`, or empty. */
export const csvDate = (d: Date | null): string => (d ? utcDateKey(d) : "");

/** Completion dates of the cycles after the first: the export's `replays`. */
export function laterCompletions(
  cycles: { number: number; status: string; finishedAt: Date | null }[],
): string[] {
  return cycles.flatMap((cycle) =>
    cycle.number > 1 && cycle.status === "COMPLETED" && cycle.finishedAt
      ? [cycle.finishedAt.toISOString()]
      : [],
  );
}
