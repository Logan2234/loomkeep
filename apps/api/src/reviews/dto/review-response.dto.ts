import type {
  ReviewVisibility,
  ReviewVoteValue,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** A review: a mandatory /10 rating + optional text on a target. */
export class ReviewResponseDto {
  id!: string;
  targetType!: WorkTargetType;
  targetId!: string;
  rating!: number;
  text!: string | null;
  visibility!: ReviewVisibility;

  /** Author-set spoiler flag — the client masks the text until revealed. */
  spoilerTag!: boolean;
  createdAt!: string;
  updatedAt!: string;

  /** Null once the author's account has been deleted — rating/text stay, identity doesn't. */
  author!: UserSummaryResponseDto | null;

  /** Upvotes minus downvotes — never negative-only display, just the net. */
  voteScore!: number;

  /** The viewer's own vote on this review, or null if they haven't voted. */
  myVote!: ReviewVoteValue | null;

  /** Written by one of the viewer's friends (never true for their own or a pseudonymous review). */
  byFriend!: boolean;
}
