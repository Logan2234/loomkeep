import type {
  StatsDomain,
  StatsWindow,
  WatchStaleness,
} from "@loomkeep/shared/contracts";
import type { ActivityDayResponseDto } from "./dto/activity-day-response.dto";
import type { BookStatsResponseDto } from "./dto/book-stats-response.dto";
import type { GameStatsResponseDto } from "./dto/game-stats-response.dto";
import type { MusicStatsResponseDto } from "./dto/music-stats-response.dto";
import type {
  PodcastStatsResponseDto,
  PodcastTemporalResponseDto,
} from "./dto/podcast-stats-response.dto";
import type { SocialStatsResponseDto } from "./dto/social-stats-response.dto";
import type { StatsOverviewResponseDto } from "./dto/stats-overview-response.dto";
import type { VideoStatsResponseDto } from "./dto/video-stats-response.dto";
import type { VideoTemporalResponseDto } from "./dto/video-temporal-response.dto";
import { computeRatingDistribution } from "./rating-distribution.util";
import { computeHourCounts, computeWeekdayCounts } from "./video-temporal.util";

// The advanced statistics are a premium feature under LICENSE-EE: ee/stats
// computes them and hands itself to AdvancedStatsHolder at startup, so the AGPL
// core never imports ee/. The core computes the free fields and, without ee/ (or
// for a free account), fills the advanced ones with the empty values below —
// the locked shape the stats page renders its teasers from.

export type OverviewAdvanced = Pick<
  StatsOverviewResponseDto,
  "ratingDistribution" | "decades" | "possession"
>;
export type VideoAdvanced = Pick<
  VideoStatsResponseDto,
  | "longestFilm"
  | "shortestFilm"
  | "genres"
  | "pausedCount"
  | "forgottenCount"
  | "longestBingeCount"
  | "moviesRewatchedCount"
  | "countries"
>;
export type GameAdvanced = Pick<
  GameStatsResponseDto,
  | "topGamesByPlaytime"
  | "topPlatforms"
  | "topGenres"
  | "avgRatingByPlatform"
  | "avgRatingByGenre"
>;
export type BookAdvanced = Pick<
  BookStatsResponseDto,
  "longestBook" | "shortestBook" | "topAuthorsByPages" | "distinctAuthorsCount"
>;
export type MusicAdvanced = Pick<
  MusicStatsResponseDto,
  "topArtists" | "releaseTypeSplit" | "mostRelistened" | "relistenShare"
>;

export type PodcastAdvanced = Pick<
  PodcastStatsResponseDto,
  | "topGenres"
  | "topAuthors"
  | "releaseListening"
  | "pausedCount"
  | "forgottenCount"
>;

/** What the core already loaded, so ee/ doesn't query it a second time. */
export interface OverviewInput {
  ratings: number[];
  rows: { releaseDate: Date | null; ownershipStatus: string | null }[];
}

export interface VideoInput {
  /** One per episode watch (season 0 excluded). */
  episodeWatches: {
    watchedAt: Date | null;
    genres: string[];
    mediaItemId: string;
    originCountries: string[];
    minutes: number;
  }[];
  completedMovies: {
    mediaItemId: string;
    originCountries: string[];
    title: string;
    runtimeMin: number | null;
    genres: string[];
    href: string;
    /** 1 + rewatches. */
    viewings: number;
  }[];
}

export interface GameInput {
  entries: {
    itemId: string;
    title: string;
    href: string;
    playtimeMinutes: number;
    genres: string[];
    platforms: string[];
  }[];
}

export interface BookInput {
  entries: {
    status: string;
    title: string;
    href: string;
    pageCount: number | null;
    authors: string[];
  }[];
}

export interface MusicInput {
  entries: {
    title: string;
    artists: string[];
    albumType: string | null;
    /** LISTENED: its first listen counts, and each relisten after it. */
    listened: boolean;
    relistens: number;
  }[];
}

/**
 * Each method returns null when this instance may not run the advanced
 * statistics (no license, see ee/licensing): the core then serves the empty
 * values, as for a free account.
 */
export interface AdvancedStatsSource {
  overview(input: OverviewInput): OverviewAdvanced | null;
  video(userId: string, input: VideoInput): Promise<VideoAdvanced | null>;
  games(userId: string, input: GameInput): Promise<GameAdvanced | null>;
  books(input: BookInput): BookAdvanced | null;
  music(input: MusicInput): MusicAdvanced | null;
  podcasts(
    userId: string,
    dormant: WatchStaleness[],
  ): Promise<PodcastAdvanced | null>;
  podcastTemporal(
    userId: string,
    period: StatsWindow,
  ): Promise<PodcastTemporalResponseDto | null>;
  videoTemporal(
    userId: string,
    period: StatsWindow,
  ): Promise<VideoTemporalResponseDto | null>;
  /** The last 365 days, zero-filled. */
  activityYear(
    userId: string,
    domains: StatsDomain[],
  ): Promise<ActivityDayResponseDto[] | null>;
  social(userId: string): Promise<SocialStatsResponseDto | null>;
}

export function emptyOverviewAdvanced(): OverviewAdvanced {
  return {
    ratingDistribution: computeRatingDistribution([]),
    decades: [],
    possession: { sufficientData: false, renseignedRatio: 0 },
  };
}

export const EMPTY_VIDEO_ADVANCED: VideoAdvanced = {
  longestFilm: null,
  shortestFilm: null,
  genres: [],
  pausedCount: 0,
  forgottenCount: 0,
  longestBingeCount: 0,
  moviesRewatchedCount: 0,
  countries: [],
};

export const EMPTY_GAME_ADVANCED: GameAdvanced = {
  topGamesByPlaytime: [],
  topPlatforms: [],
  topGenres: [],
  avgRatingByPlatform: [],
  avgRatingByGenre: [],
};

export const EMPTY_BOOK_ADVANCED: BookAdvanced = {
  longestBook: null,
  shortestBook: null,
  topAuthorsByPages: [],
  distinctAuthorsCount: 0,
};

export const EMPTY_MUSIC_ADVANCED: MusicAdvanced = {
  topArtists: [],
  releaseTypeSplit: [],
  mostRelistened: [],
  relistenShare: 0,
};

export const EMPTY_PODCAST_ADVANCED: PodcastAdvanced = {
  topGenres: [],
  topAuthors: [],
  releaseListening: null,
  pausedCount: 0,
  forgottenCount: 0,
};

export function emptyPodcastTemporal(): PodcastTemporalResponseDto {
  return {
    byWeekday: computeWeekdayCounts([], "UTC"),
    byHour: computeHourCounts([], "UTC"),
  };
}

export function emptyVideoTemporal(): VideoTemporalResponseDto {
  return {
    ...emptyPodcastTemporal(),
    monthlyMinutes: [],
    yearlyMinutes: [],
    mostActiveYear: null,
  };
}

export const EMPTY_SOCIAL_STATS: SocialStatsResponseDto = {
  reviewsWritten: 0,
  avgReviewLength: null,
  ratingVsCommunity: { sufficientData: false, sampleSize: 0 },
  commentsWritten: 0,
  rootCommentsCount: 0,
  replyCommentsCount: 0,
  spoilerCommentRatio: 0,
  reviewRevisionsCount: 0,
  helpfulVotesReceived: 0,
  mostVotedReviewVotes: null,
  reactionsGiven: 0,
  reactionsReceived: 0,
  listsWritten: 0,
  listsPublicCount: 0,
  newFollowersByMonth: [],
  followerReciprocityRate: 0,
  socialActivityByMonth: [],
  contributionStreakDays: 0,
};
