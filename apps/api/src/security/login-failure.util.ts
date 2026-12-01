import type { AdminFailedLoginTargetResponseDto } from "../admin/dto/admin-security-summary-response.dto";

/** How many identifiers the "most targeted" ranking carries. */
const TOP_TARGETS_LIMIT = 5;

/**
 * Identifiers by failed-login count, most first. Ties break on the identifier so
 * the ranking doesn't reshuffle between two refreshes of the same data.
 */
export function rankFailedTargets(
  rows: { identifier: string; failures: number }[],
  limit = TOP_TARGETS_LIMIT,
): AdminFailedLoginTargetResponseDto[] {
  return [...rows]
    .sort(
      (a, b) =>
        b.failures - a.failures || a.identifier.localeCompare(b.identifier),
    )
    .slice(0, limit);
}
