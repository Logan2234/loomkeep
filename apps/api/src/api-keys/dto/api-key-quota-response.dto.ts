export class ApiKeyQuotaResponseDto {
  perMinute!: number;

  /** What premium would raise it to; null when there's nothing to upgrade to. */
  premiumPerMinute!: number | null;
}
