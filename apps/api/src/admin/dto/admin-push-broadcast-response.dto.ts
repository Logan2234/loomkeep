export class AdminPushBroadcastResultResponseDto {
  /** Distinct accounts targeted (at least one active subscription). */
  accountCount!: number;

  /** Total devices targeted, across all those accounts. */
  deviceCount!: number;
  successCount!: number;
  failureCount!: number;
}
