import { LabelCountResponseDto } from "../../common/dto/label-count-response.dto";

export class GameTopEntryResponseDto {
  title!: string;
  minutes!: number;
  href!: string;
}

// Average rating grouped by a free-form label (genre, platform…) — a game
// with several platforms/genres contributes to each group's average.
export class RatingByGroupResponseDto {
  label!: string;
  averageRating!: number;
  count!: number;
}

export class GameStatsResponseDto {
  totalPlaytimeMinutes!: number;
  avgPlaytimePerCompletedMinutes!: number | null;
  neverLaunchedCount!: number;

  /** PLAYING entries whose latest session is older than 30 days. */
  pausedInProgressCount!: number;

  /** Completed replays beyond each game's first completion. */
  replaysCount!: number;

  /** Full ranked list, minutes descending — the front caps the display. */
  topGamesByPlaytime!: GameTopEntryResponseDto[];
  topPlatforms!: LabelCountResponseDto[];
  topGenres!: LabelCountResponseDto[];
  avgRatingByPlatform!: RatingByGroupResponseDto[];
  avgRatingByGenre!: RatingByGroupResponseDto[];
}
