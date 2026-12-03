/** Persisted episode enriched with the current user's watch count. */
export class EpisodeWithWatchesResponseDto {
  id!: string;
  number!: number;
  title!: string | null;
  /** A calendar day ("2024-03-08"). */
  airDate!: string | null;
  watchCount!: number;
}
