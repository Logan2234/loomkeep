export class MusicTrackResponseDto {
  /** 1-indexed position on the whole release, numbered on across discs. */
  position!: number;
  title!: string;

  /** Track duration in milliseconds, when known. */
  durationMs!: number | null;

  /** MusicBrainz recording id: the same track on every edition. */
  recordingId!: string | null;
}
