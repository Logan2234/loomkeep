/**
 * IGDB's average time to beat, in minutes, from its players' submissions.
 * Only ever present once enough players submitted a time; any single one of
 * the three can still be null.
 */
export class GameTimeToBeatResponseDto {
  /** To the credits, without spending notable time on the extras. */
  hastilyMin!: number | null;

  /** A normal playthrough, main story plus some side content. */
  normallyMin!: number | null;

  /** 100 % completion. */
  completelyMin!: number | null;

  /** How many player submissions the averages come from. */
  submissions!: number;
}
