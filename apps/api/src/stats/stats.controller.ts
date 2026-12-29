import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type StatsDomain,
  type StatsWindow,
  type WatchStaleness,
  STATS_DOMAINS,
  STATS_WINDOWS,
  WATCH_STALENESS,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";

import { Controller, Get, HttpStatus, Query, UseGuards } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AppException } from "../common/app.exception";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { SocialFeatureGuard } from "../instance-settings/social-feature.guard";
import { DomainGateService } from "../users/domain-gate.service";
import { DomainPileResponseDto } from "../work/dto/pile-summary-response.dto";
import { ActivityDayResponseDto } from "./dto/activity-day-response.dto";
import { BookStatsResponseDto } from "./dto/book-stats-response.dto";
import { GameStatsResponseDto } from "./dto/game-stats-response.dto";
import { MusicStatsResponseDto } from "./dto/music-stats-response.dto";
import {
  PodcastStatsResponseDto,
  PodcastTemporalResponseDto,
} from "./dto/podcast-stats-response.dto";
import { SocialStatsResponseDto } from "./dto/social-stats-response.dto";
import { StatsOverviewResponseDto } from "./dto/stats-overview-response.dto";
import { StatsWorkResponseDto } from "./dto/stats-work-response.dto";
import { VideoStatsResponseDto } from "./dto/video-stats-response.dto";
import { VideoTemporalResponseDto } from "./dto/video-temporal-response.dto";
import { PileService } from "./pile.service";
import { StatsService } from "./stats.service";
import { VideoStatsService } from "./video-stats.service";

const DOMAIN_CHOICES = ["ALL", ...STATS_DOMAINS] as const;

@Controller("stats")
export class StatsController {
  constructor(
    private readonly statsService: StatsService,
    private readonly videoStats: VideoStatsService,
    private readonly domainGate: DomainGateService,
    private readonly entitlements: EntitlementService,
    private readonly piles: PileService,
  ) {}

  /** What's left in each enabled domain's pile, unfiltered (UX-02). */
  @Get("pile")
  @ApiOkResponse({ type: DomainPileResponseDto, isArray: true })
  getPiles(
    @CurrentUser() user: JwtPayload,
    @Query("domain") domainParam = "ALL",
  ): Promise<DomainPileResponseDto[]> {
    return this.piles.getPiles(user.sub, parseDomain(domainParam));
  }

  @Get("overview")
  @ApiOkResponse({ type: StatsOverviewResponseDto })
  async getOverview(
    @CurrentUser() user: JwtPayload,
    @Query("domain") domainParam = "ALL",
  ): Promise<StatsOverviewResponseDto> {
    const domain = parseDomain(domainParam);

    if (domain !== "ALL") {
      await this.domainGate.assertEnabled(user.sub, domain);
    }

    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getOverview(user.sub, domain, premium);
  }

  @Get("year")
  @ApiOkResponse({ type: ActivityDayResponseDto, isArray: true })
  async getActivityYear(
    @CurrentUser() user: JwtPayload,
    @Query("domain") domainParam = "ALL",
  ): Promise<ActivityDayResponseDto[]> {
    const domain = parseDomain(domainParam);

    if (domain !== "ALL") {
      await this.domainGate.assertEnabled(user.sub, domain);
    }

    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getActivityYear(user.sub, domain, premium);
  }

  @Get("works")
  @ApiOkResponse({ type: StatsWorkResponseDto, isArray: true })
  async getWorks(
    @CurrentUser() user: JwtPayload,
    @Query("domain") domainParam = "ALL",
    @Query("rating") ratingParam?: string,
    @Query("decade") decadeParam?: string,
  ): Promise<StatsWorkResponseDto[]> {
    const domain = parseDomain(domainParam);

    if (domain !== "ALL") {
      await this.domainGate.assertEnabled(user.sub, domain);
    }

    const filter = parseWorksFilter(ratingParam, decadeParam);
    return this.statsService.getWorks(user.sub, domain, filter);
  }

  @Get("video")
  @ApiOkResponse({ type: VideoStatsResponseDto })
  async getVideoStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<VideoStatsResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.MEDIA);
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.videoStats.getVideoStats(user.sub, premium);
  }

  @Get("video/series")
  @ApiOkResponse({ type: StatsWorkResponseDto, isArray: true })
  async getVideoSeries(
    @CurrentUser() user: JwtPayload,
    @Query("kind") kindParam: string,
  ): Promise<StatsWorkResponseDto[]> {
    await this.domainGate.assertEnabled(user.sub, Domain.MEDIA);
    const kind = parseEnumParam(
      kindParam,
      WATCH_STALENESS,
      "series kind",
    ) as WatchStaleness;
    return this.videoStats.getVideoSeries(user.sub, kind);
  }

  @Get("video/temporal")
  @ApiOkResponse({ type: VideoTemporalResponseDto })
  async getVideoTemporal(
    @CurrentUser() user: JwtPayload,
    @Query("period") periodParam = "ALL",
  ): Promise<VideoTemporalResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.MEDIA);
    const period = parseEnumParam(
      periodParam,
      STATS_WINDOWS,
      "stats window",
    ) as StatsWindow;
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.videoStats.getVideoTemporal(user.sub, period, premium);
  }

  @Get("games")
  @ApiOkResponse({ type: GameStatsResponseDto })
  async getGameStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<GameStatsResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.GAMES);
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getGameStats(user.sub, premium);
  }

  @Get("books")
  @ApiOkResponse({ type: BookStatsResponseDto })
  async getBookStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<BookStatsResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.BOOKS);
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getBookStats(user.sub, premium);
  }

  @Get("music")
  @ApiOkResponse({ type: MusicStatsResponseDto })
  async getMusicStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<MusicStatsResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.MUSIC);
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getMusicStats(user.sub, premium);
  }

  @Get("podcasts")
  @ApiOkResponse({ type: PodcastStatsResponseDto })
  async getPodcastStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<PodcastStatsResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.PODCASTS);
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getPodcastStats(user.sub, premium);
  }

  @Get("podcasts/shows")
  @ApiOkResponse({ type: StatsWorkResponseDto, isArray: true })
  async getDormantShows(
    @CurrentUser() user: JwtPayload,
    @Query("kind") kindParam: string,
  ): Promise<StatsWorkResponseDto[]> {
    await this.domainGate.assertEnabled(user.sub, Domain.PODCASTS);
    const kind = parseEnumParam(
      kindParam,
      WATCH_STALENESS,
      "show kind",
    ) as WatchStaleness;
    return this.statsService.getDormantShows(user.sub, kind);
  }

  @Get("podcasts/temporal")
  @ApiOkResponse({ type: PodcastTemporalResponseDto })
  async getPodcastTemporal(
    @CurrentUser() user: JwtPayload,
    @Query("period") periodParam = "ALL",
  ): Promise<PodcastTemporalResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.PODCASTS);
    const period = parseEnumParam(
      periodParam,
      STATS_WINDOWS,
      "stats window",
    ) as StatsWindow;
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getPodcastTemporal(user.sub, period, premium);
  }

  @Get("social")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: SocialStatsResponseDto })
  async getSocialStats(
    @CurrentUser() user: JwtPayload,
  ): Promise<SocialStatsResponseDto> {
    const premium = await this.entitlements.isEffectivelyPremium(user.sub);
    return this.statsService.getSocialStats(user.sub, premium);
  }
}

function parseDomain(value: string): StatsDomain | "ALL" {
  return parseEnumParam(value, DOMAIN_CHOICES, "stats domain");
}

function parseWorksFilter(
  ratingParam?: string,
  decadeParam?: string,
): { rating?: number; decade?: number } {
  if (ratingParam !== undefined && decadeParam !== undefined) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.StatsRatingOrDecadeOnly,
      undefined,
      "Pass either 'rating' or 'decade', not both",
    );
  }

  if (ratingParam !== undefined) {
    const rating = Number(ratingParam);

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.StatsInvalidRating,
        undefined,
        "'rating' must be an integer 1-10",
      );
    }

    return { rating };
  }

  if (decadeParam !== undefined) {
    const decade = Number(decadeParam);

    if (!Number.isInteger(decade) || decade % 10 !== 0) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.StatsInvalidDecade,
        undefined,
        "'decade' must be a multiple of 10",
      );
    }

    return { decade };
  }

  throw new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.StatsRatingOrDecadeRequired,
    undefined,
    "Pass either 'rating' or 'decade'",
  );
}
