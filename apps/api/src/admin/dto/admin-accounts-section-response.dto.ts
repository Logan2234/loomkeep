import type { Locale } from "@loomkeep/shared/catalog";
import type {
  AccountDeletionReason,
  AcquisitionSource,
  ProfileAccess,
} from "@loomkeep/shared/enums";
import { AdminNewAccountsTrendResponseDto } from "./admin-new-accounts-trend-response.dto";

/**
 * One signup-month cohort. `retention[i]` is the share (0-100) of the cohort
 * still active `i` calendar months after signing up; index 0 is the signup
 * month itself. The array is shorter for recent cohorts (no future months).
 */
export class AdminCohortRowResponseDto {
  /** UTC ISO date of the cohort month's first day. */
  month!: string;

  /** Accounts created that month. */
  size!: number;
  retention!: number[];
}

/** How many accounts enabled exactly `domains` domains (out of the 6 that exist). */
export class AdminEnabledDomainsBucketResponseDto {
  domains!: number;
  accounts!: number;
}

export class AdminProfileAccessCountResponseDto {
  access!: ProfileAccess;
  count!: number;
}

/** Raw engagement counters, no time window beyond the dormancy threshold. */
export class AdminAccountHealthResponseDto {
  /** Accounts with a session used in the last 24 hours — feeds the KPI strip, not the health card. */
  active24h!: number;

  /** Accounts with a session used in the last 30 days — same, KPI strip only. */
  active30d!: number;

  /** No session used in the last DORMANT_AFTER_DAYS days (accounts that never signed in count as dormant). */
  dormant!: number;

  /** Non-expired refresh tokens, i.e. live sessions across every account. */
  activeSessions!: number;
  emailVerified!: number;
  withPush!: number;

  /** Opted into the release newsletter (User.notifyNewsletter). */
  withNewsletter!: number;

  /** Opted into "new episode" email alerts (User.notifyEmail) — distinct from the newsletter. */
  withEpisodeEmail!: number;
}

/** One age bracket in years, e.g. "25-34"; the last bracket ("65+") has no upper bound. */
export class AdminAgeBucketResponseDto {
  label!: string;
  count!: number;
}

export class AdminAgeStatsResponseDto {
  /** Always the same brackets, zero-filled — only accounts with a birthDate are counted. */
  distribution!: AdminAgeBucketResponseDto[];

  /** Share (0-100) of all accounts with a birthDate set. */
  birthDateSetPercent!: number;

  /** Share (0-100) of all accounts with 18+ content enabled. */
  adultContentPercent!: number;
}

export class AdminLocaleCountResponseDto {
  /** Paraglide locale code. */
  locale!: Locale;
  count!: number;
}

export class AdminDepartureReasonCountResponseDto {
  reason!: AccountDeletionReason;
  count!: number;
}

export class AdminAcquisitionSourceCountResponseDto {
  source!: AcquisitionSource;
  count!: number;
}

export class AdminAcquisitionStatsResponseDto {
  /** Descending by count. */
  bySource!: AdminAcquisitionSourceCountResponseDto[];

  /** Latest free texts given with `OTHER`, newest accounts first. */
  recentOther!: string[];
}

export class AdminAccountsSectionResponseDto {
  generatedAt!: string;
  total!: number;
  newAccounts!: AdminNewAccountsTrendResponseDto;

  /** Oldest cohort first — rows get shorter as they get more recent. */
  cohorts!: AdminCohortRowResponseDto[];

  /** Descending by account count. */
  byEnabledDomainCount!: AdminEnabledDomainsBucketResponseDto[];

  /** Descending by count. */
  byProfileAccess!: AdminProfileAccessCountResponseDto[];
  health!: AdminAccountHealthResponseDto;
  age!: AdminAgeStatsResponseDto;

  /** Descending by count. */
  byLocale!: AdminLocaleCountResponseDto[];

  /** Reasons given by accounts deleted in the last 12 months, descending by count. */
  departureReasons!: AdminDepartureReasonCountResponseDto[];

  /** Accounts self-deleted in the last 12 months, with or without a reason. */
  departures!: number;
  acquisition!: AdminAcquisitionStatsResponseDto;
}
