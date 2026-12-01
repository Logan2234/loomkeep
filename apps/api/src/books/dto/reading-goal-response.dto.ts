/** A user's yearly reading target and their progress towards it. */
export class ReadingGoalResponseDto {
  year!: number;
  target!: number;

  /** Books finished during `year`, counting rereads. */
  completed!: number;
}
