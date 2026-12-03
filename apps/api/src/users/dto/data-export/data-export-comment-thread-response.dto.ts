import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { DataExportCommentThread } from "../../../account/data-export.types";

export class DataExportCommentThreadResponseDto implements DataExportCommentThread {
  /**
   * What the discussion is about.
   * @example "MEDIA"
   */
  targetType!: WorkTargetType;

  /**
   * The work, season or episode's id.
   * @example "cmd1n2k3l0000abcd"
   */
  targetId!: string;

  /**
   * How far it was read.
   * @example "2026-10-06T21:30:00.000Z"
   */
  lastReadAt!: string | null;

  /**
   * Its notifications muted.
   * @example false
   */
  muted!: boolean;

  /**
   * Pinned to the top of the discussions.
   * @example false
   */
  pinned!: boolean;

  /**
   * No longer followed.
   * @example false
   */
  unfollowed!: boolean;
}
