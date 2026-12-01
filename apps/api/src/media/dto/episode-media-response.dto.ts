export class EpisodeVideoResponseDto {
  key!: string;
  type!: string;
}

/** An episode's live image gallery and videos (TMDB), for its side panel. */
export class EpisodeMediaResponseDto {
  /** Stills, largest useful size, the main one first. */
  images!: string[];

  /** YouTube videos (trailers, teasers, clips). */
  videos!: EpisodeVideoResponseDto[];
}
