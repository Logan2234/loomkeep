export class AdminFailedLoginTargetResponseDto {
  /** Email or username the failed attempts were made against. */
  identifier!: string;
  failures!: number;
}

/**
 * Header summary of the admin "Sécurité" page. Scoped to LOGIN_FAILED: the other
 * event types are deliberate account actions the log already reads well as a
 * list, whereas failed logins only mean something as a rate. The three windows
 * mirror the ones /admin/stats uses for account activity (24 h / 7 j / 30 j).
 */
export class AdminSecuritySummaryResponseDto {
  loginFailed24h!: number;
  loginFailed7d!: number;
  loginFailed30d!: number;

  /** Every failed login ever logged. */
  loginFailedTotal!: number;

  /** Most-targeted identifiers over the last 7 days, most failures first. */
  topTargets7d!: AdminFailedLoginTargetResponseDto[];
}
