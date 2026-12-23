/**
 * Flat, per-domain CSV export meant for migrating to another tool (as opposed
 * to `UserDataExportResponseDto`, the nested GDPR dump) — one row per library entry.
 */
export class CsvExportResponseDto {
  csv!: string;
}
