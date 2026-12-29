import type { SessionDomain } from "@loomkeep/shared/contracts";
import { NextEpisodeResponseDto } from "../../media/dto/next-episode-response.dto";
import type {
  HomeScreenWidgetAddedDto,
  HomeScreenWidgetFeedDto,
  HomeScreenWidgetInProgressDto,
  HomeScreenWidgetProgressionDto,
  HomeScreenWidgetReleaseDto,
  HomeScreenWidgetSessionDto,
  HomeScreenWidgetShowDto,
  HomeScreenWidgetTimerDto,
  HomeScreenWidgetTokenDto,
} from "../home-screen-widget.types";

export class HomeScreenWidgetTokenResponseDto implements HomeScreenWidgetTokenDto {
  token!: string;
}

export class HomeScreenWidgetShowResponseDto implements HomeScreenWidgetShowDto {
  entryId!: string;
  title!: string;
  coverUrl!: string | null;
  path!: string;
  next!: NextEpisodeResponseDto;
  watchedEpisodes!: number;
  totalEpisodes!: number;
}

export class HomeScreenWidgetReleaseResponseDto implements HomeScreenWidgetReleaseDto {
  kind!: "EPISODE" | "MOVIE" | "GAME";
  title!: string;
  coverUrl!: string | null;
  path!: string;
  seasonNumber!: number | null;
  episodeNumber!: number | null;
  airDate!: string;
  releasePrecision?: "DAY" | "MONTH";
}

export class HomeScreenWidgetTimerResponseDto implements HomeScreenWidgetTimerDto {
  domain!: SessionDomain;
  entryId!: string;
  title!: string;
  coverUrl!: string | null;
  path!: string;
  elapsedSeconds!: number;
  paused!: boolean;
}

export class HomeScreenWidgetSessionResponseDto implements HomeScreenWidgetSessionDto {
  domain!: SessionDomain;
  entryId!: string;
  title!: string;
  coverUrl!: string | null;
  path!: string;
  durationMinutes!: number;
  occurredAt!: string;
}

export class HomeScreenWidgetProgressionResponseDto implements HomeScreenWidgetProgressionDto {
  xp!: number;
  level!: number;
  xpInLevel!: number;
  xpToNext!: number;
  streakDays!: number;
  streakSecuredToday!: boolean;
  today!: string;
  activeDays!: string[];
}

export class HomeScreenWidgetAddedResponseDto implements HomeScreenWidgetAddedDto {
  kind!: "SERIES" | "MOVIE" | "ANIME" | "GAME" | "BOOK" | "ALBUM";
  title!: string;
  coverUrl!: string | null;
  path!: string;
  addedAt!: string;
}

export class HomeScreenWidgetInProgressResponseDto implements HomeScreenWidgetInProgressDto {
  domain!: "GAMES" | "BOOKS" | "PODCASTS";
  title!: string;
  coverUrl!: string | null;
  path!: string;
  count!: number;
  pageCount!: number | null;
  latestEpisodeTitle!: string | null;
}

export class HomeScreenWidgetFeedResponseDto implements HomeScreenWidgetFeedDto {
  enabledDomains!: string[];
  toWatch!: HomeScreenWidgetShowResponseDto[];
  releases!: HomeScreenWidgetReleaseResponseDto[];
  timer!: HomeScreenWidgetTimerResponseDto | null;
  sessions!: HomeScreenWidgetSessionResponseDto[];
  weekMinutes!: number;
  progression!: HomeScreenWidgetProgressionResponseDto | null;
  added!: HomeScreenWidgetAddedResponseDto[];
  inProgress!: HomeScreenWidgetInProgressResponseDto[];
}
