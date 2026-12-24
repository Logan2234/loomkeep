import type {
  ReportCategory,
  ReportMotif,
  ReportStatus,
  ReportTargetType,
} from "@loomkeep/shared/enums";

/** A report about this account's content; who sent it and their words stay out. */
/** A report about this account's content: never who sent it nor their words. */
export class DataExportReportAboutMeResponseDto {
  /**
   * What was reported.
   * @example "COMMENT"
   */
  targetType!: ReportTargetType;

  /**
   * The report's category.
   * @example "SPAM"
   */
  category!: ReportCategory | null;

  /**
   * Its precise motive.
   * @example "SPAM_PROMOTIONAL"
   */
  motif!: ReportMotif | null;

  /**
   * PENDING, RESOLVED or DISMISSED.
   * @example "DISMISSED"
   */
  status!: ReportStatus;

  /**
   * When it was sent.
   * @example "2026-10-06T21:30:00.000Z"
   */
  createdAt!: string;

  /**
   * When moderation closed it.
   * @example "2026-10-07T09:00:00.000Z"
   */
  resolvedAt!: string | null;
}
