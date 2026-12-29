import { MonthCountResponseDto } from "./social-stats-response.dto";

export class PodcastTopShowResponseDto {
  title!: string;

  /** Its listens of a known length. */
  durationMin!: number;

  episodes!: number;
}

export class PodcastStatsResponseDto {
  /** Every episode listened to, a repeat each time, dated or not. */
  episodesListened!: number;

  /** Time of the listens below: a feed sometimes leaves an episode's length out. */
  listenDurationMin!: number;

  /** Among `episodesListened`, those whose episode has a known length. */
  timedListens!: number;

  /**
   * Dated listens per UTC month, ascending, only months with one. "I've
   * listened to everything up to here" leaves its listens without a date.
   */
  listensByMonth!: MonthCountResponseDto[];

  /** The most listened shows, by time then by episodes, at most ten. */
  topShows!: PodcastTopShowResponseDto[];
}
