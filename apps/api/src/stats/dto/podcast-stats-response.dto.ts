import { ApiProperty } from "@nestjs/swagger";
import { MonthCountResponseDto } from "./social-stats-response.dto";
import {
  HourCountResponseDto,
  WeekdayCountResponseDto,
} from "./video-temporal-response.dto";

export class PodcastTopShowResponseDto {
  title!: string;

  /** Its listens of a known length. */
  durationMin!: number;

  episodes!: number;
}

/** A genre or an author, by the listens of its shows. */
export class PodcastRankResponseDto {
  label!: string;

  /** Its listens of a known length. */
  durationMin!: number;

  episodes!: number;
}

/** How soon the member hears an episode once it is out. */
export class PodcastReleaseListeningResponseDto {
  medianHours!: number;

  /** 0..1, heard within seven days. */
  withinWeekShare!: number;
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

  /** By Apple's main categories, by time then by episodes. */
  topGenres!: PodcastRankResponseDto[];

  /** Who makes the shows, by time then by episodes. */
  topAuthors!: PodcastRankResponseDto[];

  /** Null until enough new episodes were heard to tell. */
  @ApiProperty({ type: PodcastReleaseListeningResponseDto, nullable: true })
  releaseListening!: PodcastReleaseListeningResponseDto | null;

  /** Shows with episodes waiting, not listened to for one to six months. */
  pausedCount!: number;

  /** Same, for more than six months. */
  forgottenCount!: number;
}

/** When the member listens, within the requested `StatsWindow`. */
export class PodcastTemporalResponseDto {
  /** 7 zero-filled buckets. */
  byWeekday!: WeekdayCountResponseDto[];

  /** 24 zero-filled buckets. */
  byHour!: HourCountResponseDto[];
}
