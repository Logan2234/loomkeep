import type { Emote } from "@loomkeep/shared/enums";
import type { DataExportActivityReaction } from "../../../account/data-export.types";

export class DataExportActivityReactionResponseDto implements DataExportActivityReaction {
  /**
   * The activity reacted to.
   * @example "cm1q2w3e4r5t6y7u8i9o0p1a"
   */
  eventId!: string;

  /**
   * The reaction.
   * @example "LOVE"
   */
  emote!: Emote;

  /**
   * When it was added.
   * @example "2026-09-30T21:00:00.000Z"
   */
  createdAt!: string;
}
