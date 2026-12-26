/** The next episode to watch (first released, unwatched regular episode). */
export class NextEpisodeResponseDto {
  episodeId!: string;
  seasonNumber!: number;
  episodeNumber!: number;

  /** Its name and length: read by the library list only, null elsewhere. */
  title!: string | null;
  runtimeMin!: number | null;
}
