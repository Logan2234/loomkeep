/** What a work's reviews add up to, over those the viewer may see. */
export class ReviewSummaryResponseDto {
  /** Reviews the viewer may see, their own included. */
  count!: number;

  /** The same, without the viewer's own review. */
  othersCount!: number;

  /** Mean rating (0–10), null without any review. */
  average!: number | null;

  /** Mean rating of the reviews written by the viewer's friends, null without any. */
  friendsAverage!: number | null;

  /** How many reviews give each rounded rating: index 0 to 10. */
  distribution!: number[];
}
