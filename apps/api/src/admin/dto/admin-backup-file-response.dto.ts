/**
 * One persisted backup dump on disk, for the admin "Sauvegarde" page's
 * list/download/delete UI. Produced by the daily `backup.run` cron (also
 * triggerable on demand from /admin/jobs or the Sauvegarde page itself) —
 * pruned to the 7 most recent.
 */
export class AdminBackupFileResponseDto {
  id!: string;
  filename!: string;
  sizeBytes!: number;
  createdAt!: string;
  status!: "AVAILABLE" | "MISSING";
  /** The dump taken before the last restore: kept apart from the 7 nightly ones. */
  preRestore!: boolean;
}
