/** Outcome of re-syncing every stale item in a domain. */
export class AdminCacheResyncStaleResultResponseDto {
  /** Items that refreshed successfully. */
  resynced!: number;

  /** Items whose source refresh failed (left untouched). */
  failed!: number;
}
