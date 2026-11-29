/** Committed imports for one source, all accounts and all time. */
export class AdminImportSourceStatResponseDto {
  /** Import source id ("tvtime", "storygraph", "goodreads", "steam"). */
  sourceId!: string;
  runs!: number;

  /** Items written by those runs. */
  items!: number;
}

/**
 * Header summary of the admin "Imports" page. Computed over every logged run,
 * never over the page currently displayed — the list is paginated and filtered,
 * so a client-side total would drift as soon as the admin scrolls or filters.
 */
export class AdminImportSummaryResponseDto {
  total!: number;
  success!: number;
  failure!: number;

  /** Share (0-100) of runs that succeeded; null while nothing was ever imported. */
  successPercent!: number | null;

  /** Most items first. */
  bySource!: AdminImportSourceStatResponseDto[];
}
