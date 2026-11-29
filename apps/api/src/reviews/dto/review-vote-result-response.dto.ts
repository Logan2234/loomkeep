import type { ReviewVoteValue } from "@loomkeep/shared/enums";

/** Result of casting (or replacing) a vote on someone else's review. */
export class ReviewVoteResultResponseDto {
  score!: number;
  myVote!: ReviewVoteValue;
}
