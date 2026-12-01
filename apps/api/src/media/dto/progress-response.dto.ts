import { NextEpisodeResponseDto } from "./next-episode-response.dto";

export class ProgressResponseDto {
  watchedEpisodes!: number;
  totalEpisodes!: number;

  /** One-click "resume" target; null when caught up (or nothing released next). */
  nextEpisode!: NextEpisodeResponseDto | null;
}
