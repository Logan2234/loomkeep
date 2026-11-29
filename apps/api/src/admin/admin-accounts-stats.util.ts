import type {
  AdminAgeBucketResponseDto,
  AdminCohortRowResponseDto,
  AdminEnabledDomainsBucketResponseDto,
} from "./dto/admin-accounts-section-response.dto";

/**
 * How many signup-month cohorts the retention table shows. More than six
 * adds mostly long-tail rows and makes the table difficult to scan.
 */
export const COHORT_MONTHS = 6;

/** Ascending UTC month starts, oldest first, the last one being `now`'s month. */
export function cohortMonthStarts(now: Date, count = COHORT_MONTHS): Date[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return Array.from(
    { length: count },
    (_, i) => new Date(Date.UTC(y, m - (count - 1 - i), 1)),
  );
}

/** An account reduced to what retention needs: when it joined, when it was last seen. */
export interface CohortUser {
  createdAt: Date;
  /** Most recent `RefreshToken.lastUsedAt`, or null when the account never held a session. */
  lastActiveAt: Date | null;
}

/**
 * Monthly retention table: one row per signup month, one column per month
 * elapsed since.
 *
 * Retention is read as *survival*: a user counts as retained at month M when
 * their last session is at or after the start of M. We only keep the latest
 * use of each refresh token (`lastUsedAt` is bumped in place on rotation), so
 * per-month presence isn't recoverable — survival is the honest reading of the
 * data we have, and it keeps every row monotonically decreasing.
 */
export function cohortRetention(
  users: CohortUser[],
  monthStarts: Date[],
): AdminCohortRowResponseDto[] {
  return monthStarts.map((start, row) => {
    const end =
      row + 1 < monthStarts.length
        ? monthStarts[row + 1].getTime()
        : Number.POSITIVE_INFINITY;
    const cohort = users.filter((u) => {
      const t = u.createdAt.getTime();
      return t >= start.getTime() && t < end;
    });

    // Columns run from the signup month to the current month only.
    const retention = monthStarts.slice(row).map((col) => {
      if (cohort.length === 0) return 0;
      const alive = cohort.filter(
        (u) => u.lastActiveAt !== null && u.lastActiveAt >= col,
      ).length;
      return Math.round((alive / cohort.length) * 100);
    });

    return { month: start.toISOString(), size: cohort.length, retention };
  });
}

/**
 * How many accounts enabled exactly N domains, descending by account count.
 * Buckets with no account are dropped — an empty row carries no information.
 */
export function enabledDomainCountBuckets(
  users: { enabledDomains: string[] }[],
): AdminEnabledDomainsBucketResponseDto[] {
  const counts = new Map<number, number>();

  for (const u of users) {
    const n = u.enabledDomains.length;
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([domains, accounts]) => ({ domains, accounts }))
    .sort((a, b) => b.accounts - a.accounts || b.domains - a.domains);
}

/** Fixed age brackets for the "Âge des utilisateurs" histogram — always shown zero-filled. */
const AGE_BUCKETS: { label: string; min: number; max: number | null }[] = [
  { label: "<18", min: 0, max: 17 },
  { label: "18-24", min: 18, max: 24 },
  { label: "25-34", min: 25, max: 34 },
  { label: "35-44", min: 35, max: 44 },
  { label: "45-54", min: 45, max: 54 },
  { label: "55-64", min: 55, max: 64 },
  { label: "65+", min: 65, max: null },
];

/** Age in whole years at `now`, accounting for whether this year's birthday has passed yet. */
export function ageInYears(birthDate: Date, now: Date): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const hadBirthdayThisYear =
    now.getUTCMonth() > birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() &&
      now.getUTCDate() >= birthDate.getUTCDate());
  if (!hadBirthdayThisYear) age -= 1;
  return age;
}

/** The bracket `birthDate` falls in at `now`, its label as the histogram shows it. */
export function ageBracket(birthDate: Date, now: Date): string | null {
  const age = ageInYears(birthDate, now);
  return (
    AGE_BUCKETS.find((b) => age >= b.min && (b.max === null || age <= b.max))
      ?.label ?? null
  );
}

/**
 * Age histogram over accounts with a birthDate set — always the full set of
 * brackets, zero-filled, same convention as the ratings distribution (a
 * bracket missing from the chart would read as "no data" rather than "zero").
 */
export function ageDistributionBuckets(
  birthDates: Date[],
  now: Date,
): AdminAgeBucketResponseDto[] {
  const counts = new Map(AGE_BUCKETS.map((b) => [b.label, 0]));

  for (const birthDate of birthDates) {
    const age = ageInYears(birthDate, now);
    const bucket = AGE_BUCKETS.find(
      (b) => age >= b.min && (b.max === null || age <= b.max),
    );
    if (bucket) counts.set(bucket.label, (counts.get(bucket.label) ?? 0) + 1);
  }

  return AGE_BUCKETS.map((b) => ({
    label: b.label,
    count: counts.get(b.label) ?? 0,
  }));
}
