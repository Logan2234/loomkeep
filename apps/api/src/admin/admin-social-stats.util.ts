import type { ReportCategory } from "@loomkeep/shared/enums";
import type { AdminTopReporterResponseDto } from "./dto/admin-reports-summary-response.dto";
import type {
  AdminReportCategoryCountResponseDto,
  AdminTopContributorResponseDto,
} from "./dto/admin-social-stats-response.dto";

/** How many writers the "Top contributeurs" ranking carries. */
const TOP_CONTRIBUTORS_LIMIT = 5;

/** How many accounts the "Top signaleurs" ranking carries. */
const TOP_REPORTERS_LIMIT = 5;

/**
 * Who files the reports, descending — the moderation queue's own ranking, so an
 * admin can tell a genuinely reported instance from one account flagging
 * everything. Same resolution rule as {@link rankContributors}: an id whose
 * username didn't resolve is dropped rather than shown anonymously.
 */
export function rankReporters(
  /** userId → reports filed. */
  counts: Map<string, number>,
  usernames: Map<string, string>,
  limit = TOP_REPORTERS_LIMIT,
): AdminTopReporterResponseDto[] {
  return [...counts.entries()]
    .flatMap(([id, reports]) => {
      const username = usernames.get(id);
      return username ? [{ username, reports }] : [];
    })
    .sort(
      (a, b) => b.reports - a.reports || a.username.localeCompare(b.username),
    )
    .slice(0, limit);
}

/**
 * Reports grouped by category, descending — `counts` excludes `null`
 * (pre-picker reports) at the call site, this just orders what's left.
 */
export function rankByCategory(
  counts: Map<ReportCategory, number>,
): AdminReportCategoryCountResponseDto[] {
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

/** One account's writing volume, as counted separately on each table. */
export interface ContributionCounts {
  /** userId → count. */
  reviews: Map<string, number>;
  /** userId → count (tombstones already excluded by the caller). */
  comments: Map<string, number>;
}

/** Every account that ever wrote a review or a standing comment. */
export function contributorIds(counts: ContributionCounts): Set<string> {
  return new Set([...counts.reviews.keys(), ...counts.comments.keys()]);
}

/**
 * Reviews + comments per account, descending. `usernames` resolves the ids the
 * caller looked up; an id with no username (deleted mid-refresh) is dropped
 * rather than shown as an anonymous row.
 */
export function rankContributors(
  counts: ContributionCounts,
  usernames: Map<string, string>,
  limit = TOP_CONTRIBUTORS_LIMIT,
): AdminTopContributorResponseDto[] {
  const totals = new Map<string, number>();

  for (const [id, n] of counts.reviews)
    totals.set(id, (totals.get(id) ?? 0) + n);
  for (const [id, n] of counts.comments)
    totals.set(id, (totals.get(id) ?? 0) + n);

  return [...totals.entries()]
    .flatMap(([id, contributions]) => {
      const username = usernames.get(id);
      return username ? [{ username, contributions }] : [];
    })
    .sort(
      (a, b) =>
        b.contributions - a.contributions ||
        a.username.localeCompare(b.username),
    )
    .slice(0, limit);
}
