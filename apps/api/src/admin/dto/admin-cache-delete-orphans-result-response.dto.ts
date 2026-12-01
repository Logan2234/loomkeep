/** Outcome of purging every orphaned (unreferenced) item in a domain. */
export class AdminCacheDeleteOrphansResultResponseDto {
  /** Items removed from the cache. */
  deleted!: number;

  /** Orphans left alone because a review/comment/activity row still targets them. */
  skipped!: number;
}
