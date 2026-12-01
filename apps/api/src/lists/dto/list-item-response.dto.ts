import type { ListItemTargetType } from "@loomkeep/shared/contracts";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";
import { ReviewTargetSummaryResponseDto } from "../../reviews/dto/review-target-summary-response.dto";

export class ListItemResponseDto {
  id!: string;
  targetType!: ListItemTargetType;
  targetId!: string;
  position!: number;
  addedAt!: string;

  /** Why it's on the list, written by whoever edits it. */
  note!: string | null;
  target!: ReviewTargetSummaryResponseDto | null;

  /**
   * Who added it. Only sent to the owner and editors, and only on a list that
   * has editors — the editors of a list stay private to its collaborators.
   * `null` when that person has left the list or deleted their account.
   */
  addedBy?: UserSummaryResponseDto | null;
}
