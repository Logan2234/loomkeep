import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type PagedResult,
  REVIEW_TARGET_DOMAIN,
} from "@loomkeep/shared/contracts";
import { WorkTargetType } from "@loomkeep/shared/enums";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { REPORT_THROTTLE } from "../common/throttle.constants";
import { SocialFeatureGuard } from "../instance-settings/social-feature.guard";
import { CreateReportBody } from "../reports/dto/create-report.dto";
import { ReportService } from "../reports/report.service";
import { DomainGateService } from "../users/domain-gate.service";
import {
  BatchDeleteReviewsBody,
  BatchVisibilityBody,
} from "./dto/batch-reviews.dto";
import { MyReviewResponseDto } from "./dto/my-review-response.dto";
import { ReviewBatchResultResponseDto } from "./dto/review-batch-result-response.dto";
import { ReviewResponseDto } from "./dto/review-response.dto";
import { ReviewRevisionResponseDto } from "./dto/review-revision-response.dto";
import { ReviewSummaryResponseDto } from "./dto/review-summary-response.dto";
import { ReviewUnvoteResultResponseDto } from "./dto/review-unvote-result-response.dto";
import { ReviewVoteResultResponseDto } from "./dto/review-vote-result-response.dto";
import { UpsertReviewBody } from "./dto/upsert-review.dto";
import { VoteReviewBody } from "./dto/vote-review.dto";
import { ReviewVoteService } from "./review-vote.service";
import { ReviewService, type ReviewSort } from "./review.service";

const REVIEW_SORTS: readonly ReviewSort[] = ["useful", "recent", "friends"];

function parseTarget(type: string): WorkTargetType {
  return parseEnumParam(type, Object.values(WorkTargetType), "target type", {
    caseSensitive: true,
    errorCode: ErrorCode.ReviewUnknownTargetType,
    includeDetails: false,
    message: "Unknown review target type",
  });
}

@Controller("reviews")
export class ReviewController {
  constructor(
    private readonly reviews: ReviewService,
    private readonly votes: ReviewVoteService,
    private readonly reports: ReportService,
    private readonly domainGate: DomainGateService,
  ) {}

  // Own reviews remain available when social features are disabled.

  @Get("me")
  @ApiOkResponse({ type: MyReviewResponseDto, isArray: true })
  listMine(@CurrentUser() user: JwtPayload): Promise<MyReviewResponseDto[]> {
    return this.reviews.listMine(user.sub);
  }

  @Post("me/batch/delete")
  @ApiCreatedResponse({ type: ReviewBatchResultResponseDto })
  async removeMany(
    @CurrentUser() user: JwtPayload,
    @Body() body: BatchDeleteReviewsBody,
  ): Promise<ReviewBatchResultResponseDto> {
    return { count: await this.reviews.removeMany(user.sub, body.ids) };
  }

  @Post("me/batch/visibility")
  @ApiCreatedResponse({ type: ReviewBatchResultResponseDto })
  async setVisibilityMany(
    @CurrentUser() user: JwtPayload,
    @Body() body: BatchVisibilityBody,
  ): Promise<ReviewBatchResultResponseDto> {
    return {
      count: await this.reviews.setVisibilityMany(
        user.sub,
        body.ids,
        body.visibility,
      ),
    };
  }

  @Get("me/:type/:id")
  @ApiOkResponse({ type: ReviewResponseDto, nullable: true })
  getMine(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
  ): Promise<ReviewResponseDto | null> {
    return this.reviews.getMine(user.sub, parseTarget(type), id);
  }

  @Put("me/:type/:id")
  @ApiOkResponse({ type: ReviewResponseDto })
  async upsert(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
    @Body() body: UpsertReviewBody,
  ): Promise<ReviewResponseDto> {
    const target = parseTarget(type);
    await this.domainGate.assertEnabled(user.sub, REVIEW_TARGET_DOMAIN[target]);
    return this.reviews.upsert(user.sub, target, id, body);
  }

  @Delete("me/:type/:id")
  remove(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
  ): Promise<void> {
    return this.reviews.remove(user.sub, parseTarget(type), id);
  }

  @Get("me/:type/:id/revisions")
  @ApiOkResponse({ type: ReviewRevisionResponseDto, isArray: true })
  revisions(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
  ): Promise<ReviewRevisionResponseDto[]> {
    return this.reviews.revisions(user.sub, parseTarget(type), id);
  }

  // Other users' reviews are social-gated and visibility-filtered.

  /** Others' reviews, one page: `sort` is `useful` (default), `recent` or `friends`. */
  @Get(":type/:id")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: PagedResponseDto(ReviewResponseDto) })
  listForTarget(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
    @Query("sort") sort?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<ReviewResponseDto>> {
    const { skip, take } = parsePageQuery(page, limit, DEFAULT_PAGE_SIZE);
    return this.reviews.listForTarget(user.sub, parseTarget(type), id, {
      sort: REVIEW_SORTS.includes(sort as ReviewSort)
        ? (sort as ReviewSort)
        : "useful",
      skip,
      take,
    });
  }

  @Get(":type/:id/summary")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: ReviewSummaryResponseDto })
  summaryForTarget(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
  ): Promise<ReviewSummaryResponseDto> {
    return this.reviews.summaryForTarget(user.sub, parseTarget(type), id);
  }

  // Voting is a social-gated community action.

  @Put(":reviewId/vote")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: ReviewVoteResultResponseDto })
  vote(
    @CurrentUser() user: JwtPayload,
    @Param("reviewId") reviewId: string,
    @Body() body: VoteReviewBody,
  ): Promise<ReviewVoteResultResponseDto> {
    return this.votes.vote(user.sub, reviewId, body.value);
  }

  @Delete(":reviewId/vote")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: ReviewUnvoteResultResponseDto })
  unvote(
    @CurrentUser() user: JwtPayload,
    @Param("reviewId") reviewId: string,
  ): Promise<ReviewUnvoteResultResponseDto> {
    return this.votes.unvote(user.sub, reviewId);
  }

  @Post(":reviewId/report")
  @UseGuards(SocialFeatureGuard)
  @Throttle(REPORT_THROTTLE)
  async report(
    @CurrentUser() user: JwtPayload,
    @Param("reviewId") reviewId: string,
    @Body() body: CreateReportBody,
  ): Promise<void> {
    await this.reviews.assertVisibleTo(user.sub, reviewId);
    return this.reports.create({
      reporterId: user.sub,
      targetType: "REVIEW",
      targetId: reviewId,
      category: body.category,
      motif: body.motif,
      reason: body.reason,
    });
  }
}
