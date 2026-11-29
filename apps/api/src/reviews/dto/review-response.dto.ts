import type { ReviewDto } from "@loomkeep/shared/contracts";
import type {
  ReviewVisibility,
  ReviewVoteValue,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

export class ReviewResponseDto implements ReviewDto {
  id!: string;
  targetType!: WorkTargetType;
  targetId!: string;
  rating!: number;
  text!: string | null;
  visibility!: ReviewVisibility;
  spoilerTag!: boolean;
  createdAt!: string;
  updatedAt!: string;
  author!: UserSummaryResponseDto | null;
  voteScore!: number;
  myVote!: ReviewVoteValue | null;
  byFriend!: boolean;
}
