import { PodcastEpisodeResponseDto } from "./podcast-episode-response.dto";

/** One episode of the show's wave: a bar as tall as its length. */
export class PodcastWaveEpisodeResponseDto {
  id!: string;
  title!: string;

  /** When it came out (ISO). */
  publishedAt!: string;
  durationSec!: number | null;
  heard!: boolean;

  /** Counted as late: out since the current user follows the show, not heard. */
  waiting!: boolean;
}

/** Where the current user stands in a show, trailers aside. */
export class PodcastProgressResponseDto {
  /** Its newest episodes, the oldest of them first. */
  wave!: PodcastWaveEpisodeResponseDto[];

  /** Episodes came out before the wave's, in the catalogue or not. */
  hasEarlier!: boolean;

  /** How many episodes it has; null when the source doesn't give them all. */
  total!: number | null;

  /** The episode to hear next; null when caught up or not following. */
  next!: PodcastEpisodeResponseDto | null;

  /** Episodes waiting, as the library counts them. */
  episodesToListen!: number;

  /** How long the waiting episodes last; null when no length is known. */
  waitingMin!: number | null;

  /** Some of the waiting episodes have no length: `waitingMin` is a guess. */
  waitingEstimated!: boolean;

  /** Different episodes heard. */
  heard!: number;

  /** Time spent on it, repeats included. */
  listenedMin!: number;
  favorites!: number;
}
