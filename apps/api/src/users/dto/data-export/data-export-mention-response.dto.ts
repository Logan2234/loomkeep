import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { DataExportMention } from "../../../account/data-export.types";

/** Where and when someone named this account; their comment stays theirs. */
export class DataExportMentionResponseDto implements DataExportMention {
  /**
   * What the comment is about.
   * @example "MEDIA"
   */
  targetType!: WorkTargetType;

  /**
   * The work, season or episode's id.
   * @example "cmd1n2k3l0000abcd"
   */
  targetId!: string;

  /**
   * The comment's id, to find it in that discussion.
   * @example "cmd1n2k3l0001abcd"
   */
  commentId!: string;

  /**
   * When the comment named this account.
   * @example "2026-10-06T21:30:00.000Z"
   */
  mentionedAt!: string;
}
