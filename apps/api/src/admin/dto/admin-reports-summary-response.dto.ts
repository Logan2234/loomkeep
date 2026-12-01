export class AdminTopReporterResponseDto {
  username!: string;
  reports!: number;
}

/**
 * Header summary of the admin "Signalements" page, over the whole queue rather
 * than the cursor page on screen. Same figures as the /admin/stats "Social"
 * moderation card (they share the API-side helpers), plus the reporter ranking
 * that only makes sense next to the queue itself.
 */
export class AdminReportsSummaryResponseDto {
  pending!: number;
  resolved!: number;
  dismissed!: number;

  /** Median hours between filing and closing; null while nothing is closed. */
  medianResolutionHours!: number | null;

  /** Share (0-100) of closed reports acted on rather than dismissed; null while nothing is closed. */
  foundedPercent!: number | null;
  topReporters!: AdminTopReporterResponseDto[];
}
