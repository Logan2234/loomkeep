export class MovieReplayResponseDto {
  id!: string;

  /** ISO date the rewatch was completed; null when nothing says when. */
  finishedAt!: string | null;
}
