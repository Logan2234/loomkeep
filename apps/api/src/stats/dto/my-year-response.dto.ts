import { ApiPropertyOptional } from "@nestjs/swagger";

export class MyYearVideoResponseDto {
  movies!: number;
  episodes!: number;
  minutes!: number;
}

export class MyYearGamesResponseDto {
  finished!: number;
  minutes!: number;
}

export class MyYearBooksResponseDto {
  read!: number;
  pages!: number;
}

export class MyYearMusicResponseDto {
  listened!: number;
}

export class MyYearPodcastsResponseDto {
  episodes!: number;
  minutes!: number;
}

/**
 * Counters per domain the user keeps on, over a year or the whole library.
 * A domain left out is off, or hidden from whoever asks.
 */
export class FiguresResponseDto {
  /** Films watched (rewatches included), episodes watched, minutes in front of them. */
  @ApiPropertyOptional({ type: MyYearVideoResponseDto })
  video?: MyYearVideoResponseDto;

  /** Playthroughs finished, minutes of logged sessions. */
  @ApiPropertyOptional({ type: MyYearGamesResponseDto })
  games?: MyYearGamesResponseDto;

  /** Readings finished, pages of logged sessions. */
  @ApiPropertyOptional({ type: MyYearBooksResponseDto })
  books?: MyYearBooksResponseDto;

  /** Albums marked listened. */
  @ApiPropertyOptional({ type: MyYearMusicResponseDto })
  music?: MyYearMusicResponseDto;

  /** Episodes listened to, and the time of those whose length is known. */
  @ApiPropertyOptional({ type: MyYearPodcastsResponseDto })
  podcasts?: MyYearPodcastsResponseDto;
}

/** One calendar year at a glance (the « Mon année » widget). */
export class MyYearResponseDto extends FiguresResponseDto {
  year!: number;
}
