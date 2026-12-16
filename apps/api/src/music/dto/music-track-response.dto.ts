export class MusicTrackResponseDto {
  /** 1-indexed position within its medium (resets per disc on multi-disc releases). */
  position!: number;
  title!: string;

  /** Track duration in milliseconds, when known. */
  durationMs!: number | null;

  /** MusicBrainz recording id: the same track on every edition. */
  recordingId!: string | null;
}
