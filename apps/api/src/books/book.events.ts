// What the books module tells gamification beyond the shared entry events
// (docs/adr/0004-api-structure.md).

/**
 * The books finished in a year reached the user's goal for it. Published on
 * each finish from then on; gamification decides whether the goal pays.
 */
export class ReadingGoalReachedEvent {
  static readonly NAME = "books.reading-goal-reached";

  constructor(
    readonly userId: string,
    readonly goal: {
      id: string;
      year: number;
      target: number;
      updatedAt: Date;
    },
  ) {}
}
