import type { AdminSelfHostSurveyResponseDto } from "./admin-self-host-survey-response.dto";

export class AdminProviderCallsResponseDto {
  /** Human label ("TMDB", "Open Library"…). */
  provider!: string;

  /** Calls recorded today (UTC day). */
  calls!: number;

  /** Documented free-tier daily quota, null when the provider publishes none. */
  dailyLimit!: number | null;

  /** `calls` as a share (0-100) of `dailyLimit`; null without a limit. */
  percentUsed!: number | null;
}

export class AdminBackupSummaryResponseDto {
  createdAt!: string;
  sizeBytes!: number;
}

export class AdminOpsSignalsResponseDto {
  /**
   * Notification rows currently outstanding. Reading one deletes it (see the
   * `Notification` model), so there's no read/unread split any more — a row's
   * existence already means "unread".
   */
  notificationsTotal!: number;

  /**
   * Push subscription rows. A total, not a live/dead split: nothing tracks
   * whether an endpoint still answers.
   */
  pushSubscriptions!: number;

  /** SecurityEvent LOGIN_FAILED rows in the last 24 hours. */
  failedLogins24h!: number;
  lastBackup!: AdminBackupSummaryResponseDto | null;
}

export class AdminSelfHostedVersionResponseDto {
  version!: string;
  instances!: number;
}

/** Self-hosted instances that pinged the hosted instance in the last 30 days. */
export class AdminSelfHostedInstancesResponseDto {
  active30d!: number;

  /** Descending by instances. */
  versions!: AdminSelfHostedVersionResponseDto[];
}

export class AdminSystemSectionResponseDto {
  generatedAt!: string;

  /** Descending by calls. */
  providerCalls!: AdminProviderCallsResponseDto[];
  ops!: AdminOpsSignalsResponseDto;

  /** Null everywhere but the hosted instance, the only one receiving pings. */
  selfHostedInstances!: AdminSelfHostedInstancesResponseDto | null;

  /** Null everywhere but the hosted instance, the only one receiving answers. */
  selfHostSurvey!: AdminSelfHostSurveyResponseDto | null;
}
