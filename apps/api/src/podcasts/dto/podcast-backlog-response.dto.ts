/** What waits across the shows a library page lists. */
export class PodcastBacklogResponseDto {
  /** Shows with an episode waiting. */
  shows!: number;
  episodes!: number;

  /** How long they last; null when no length is known. */
  minutes!: number | null;

  /** Some have no length: `minutes` is a guess. */
  estimated!: boolean;
}
