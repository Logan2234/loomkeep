/** Persisted episode enriched with the current user's watch count. */
export class EpisodeWithWatchesResponseDto {
  id!: string;
  number!: number;
  title!: string | null;
  airDate!: string | null;
  watchCount!: number;
}
