export class AdminPushUserAgentStatResponseDto {
  /** Browser family derived from the stored user-agent ("Chrome", "Safari", "Inconnu"…). */
  label!: string;
  count!: number;
}

/**
 * Header summary of the "Push" tab of admin "Communications". Active
 * subscriptions only, and deliberately no alive/dead ratio: a subscription the
 * push service rejects is deleted on the spot (see `PushService`), so a dead one
 * leaves no row to count.
 */
export class AdminPushSummaryResponseDto {
  /** Subscription rows on the instance (an account can have several devices). */
  subscriptions!: number;

  /** Distinct accounts with at least one subscription. */
  accounts!: number;

  /** Most devices first. */
  byUserAgent!: AdminPushUserAgentStatResponseDto[];
}
