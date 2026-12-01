export class MusicTrackResponseDto {
  /** 1-indexed position within its medium (resets per disc on multi-disc releases). */
  position!: number;
  title!: string;

  /** Track duration in milliseconds, when known. */
  durationMs!: number | null;
}
