/**
 * The few instance counters the admin *dashboard* (/admin) and
 * /admin/communications need for their status strips, not a statistics
 * payload. Everything analytical lives on /admin/stats (the admin-*-section DTOs).
 */
export class AdminOverviewResponseDto {
  accounts!: number;

  /** Accounts created in the last 7 days (rolling window). */
  newAccountsLast7Days!: number;

  /** Distinct accounts with the app open right now (a live WebSocket). */
  connectedNow!: number;

  /** Accounts with at least one push subscription. */
  accountsWithPush!: number;

  /** Push subscription rows (an account can have several devices). */
  pushDevices!: number;

  /** Cached works across all four domains. */
  cachedItems!: number;
}
