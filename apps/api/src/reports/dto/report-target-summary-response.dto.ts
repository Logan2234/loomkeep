export class ReportTargetOwnerResponseDto {
  username!: string;
  reportCount!: number;
}

export class ReportContextMessageResponseDto {
  /** Null once the author's account is deleted. */
  authorUsername!: string | null;

  /** Null once deleted. */
  text!: string | null;
  createdAt!: string;

  /** The message the report is about. */
  reported!: boolean;
}

/** Minimal display info for whatever a report targets, resolved server-side. */
export class ReportTargetSummaryResponseDto {
  /**
   * A short excerpt/label — comment text, review text, or a username. Empty
   * when `deleted`: the client words that case in the viewer's language.
   */
  label!: string;

  /** The reported comment or message has since been deleted. */
  deleted!: boolean;

  /**
   * Changed since it was reported: what the moderator reads may not be what
   * was reported. Always false for a profile (no edit date of its own).
   */
  editedAfterReport!: boolean;

  /** The reported review's author has since deleted their account. */
  authorDeleted!: boolean;
  href!: string | null;

  /** Username of whoever owns the target (comment or review author, reported user, list owner). */
  targetOwnerUsername!: string | null;

  /**
   * MESSAGE reports only: the reported message among the few around it in
   * its conversation — moderators have no other way into a private
   * conversation, and its reporter, a member of it, hands them this much.
   */
  context?: ReportContextMessageResponseDto[];
}
