/** Admin › Services' "a newer version exists" card. */
export class AdminUpdateStatusResponseDto {
  /** Whether the instance checks for a newer version (`updateCheckEnabled`). */
  enabled!: boolean;
  currentVersion!: string;

  /** Newest version published on `main`, null before any successful check. */
  latestVersion!: string | null;
  updateAvailable!: boolean;

  /** Last successful check (ISO 8601), null before any. */
  checkedAt!: string | null;

  /** Whether the last attempt failed (network, source down); the previous result stays. */
  lastCheckFailed!: boolean;
}
