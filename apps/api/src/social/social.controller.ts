import {
  LIST_ITEM_TARGET_TYPES,
  type ListItemTargetType,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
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
import { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import {
  REPORT_THROTTLE,
  WORK_SEARCH_THROTTLE,
} from "../common/throttle.constants";
import { SocialFeatureGuard } from "../instance-settings/social-feature.guard";
import { CreateReportBody } from "../reports/dto/create-report.dto";
import { ReportService } from "../reports/report.service";
import { ActivityReactionService } from "./activity-reaction.service";
import { ActivityService, FEED_PAGE_SIZE } from "./activity.service";
import { ActivityEventResponseDto } from "./dto/activity-event-response.dto";
import { ActivityReactorResponseDto } from "./dto/activity-reactor-response.dto";
import { ConnectionResponseDto } from "./dto/connection-response.dto";
import { FollowRequestResponseDto } from "./dto/follow-request-response.dto";
import { MemberResponseDto } from "./dto/member-response.dto";
import { MemberSuggestionsResponseDto } from "./dto/member-suggestions-response.dto";
import { ReactActivityBody } from "./dto/react-activity.dto";
import { RelationshipResponseDto } from "./dto/relationship-response.dto";
import { SocialProfileResponseDto } from "./dto/social-profile-response.dto";
import { WorkFriendsResponseDto } from "./dto/work-friends-response.dto";
import { FollowService } from "./follow.service";
import { MemberService } from "./member.service";
import { ProfileService } from "./profile.service";
import { WorkFriendsService } from "./work-friends.service";

// The whole controller is gated behind SOCIAL_ENABLED (404 when off).
@UseGuards(SocialFeatureGuard)
@Controller("social")
export class SocialController {
  constructor(
    private readonly follow: FollowService,
    private readonly profiles: ProfileService,
    private readonly activity: ActivityService,
    private readonly activityReactions: ActivityReactionService,
    private readonly reports: ReportService,
    private readonly workFriendsService: WorkFriendsService,
    private readonly members: MemberService,
  ) {}

  /**
   * Home feed: aggregated milestones from the users you follow, optionally
   * narrowed to one `domain`.
   */
  @Get("feed")
  @ApiOkResponse({ type: PagedResponseDto(ActivityEventResponseDto) })
  feed(
    @CurrentUser() user: JwtPayload,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("domain") domain?: string,
  ): Promise<PagedResult<ActivityEventResponseDto>> {
    const parsed = parsePageQuery(page, limit, FEED_PAGE_SIZE);
    return this.activity.homeFeed(
      user.sub,
      parsed,
      domain
        ? parseEnumParam(domain, Object.values(Domain), "domain")
        : undefined,
    );
  }

  /** A user's detailed activity timeline (visibility-filtered). */
  @Get("users/:username/activity")
  @ApiOkResponse({ type: PagedResponseDto(ActivityEventResponseDto) })
  async userActivity(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<ActivityEventResponseDto>> {
    const target = await this.profiles.resolveTimelineTarget(
      user.sub,
      username,
    );
    // A locked (private, unfollowed) profile exposes no activity.
    if (!target) return { items: [], hasMore: false };
    const parsed = parsePageQuery(page, limit, FEED_PAGE_SIZE);
    return this.activity.profileTimeline(user.sub, target, parsed);
  }

  /**
   * Reacts to an activity, replacing the viewer's earlier reaction. `id` is
   * the item's `reactions.eventId`.
   */
  @Post("activity/:id/react")
  reactToActivity(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: ReactActivityBody,
  ): Promise<void> {
    return this.activityReactions.react(user.sub, id, body.emote);
  }

  @Delete("activity/:id/react")
  unreactToActivity(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.activityReactions.unreact(user.sub, id);
  }

  /** Who reacted to an activity, latest first. */
  @Get("activity/:id/reactors")
  @ApiOkResponse({ type: [ActivityReactorResponseDto] })
  activityReactors(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<ActivityReactorResponseDto[]> {
    return this.activityReactions.reactors(user.sub, id);
  }

  /** The friends who track a work, for its page: progress and rating. */
  @Get("works/:type/:id/friends")
  @ApiOkResponse({ type: WorkFriendsResponseDto })
  workFriends(
    @CurrentUser() user: JwtPayload,
    @Param("type") type: string,
    @Param("id") id: string,
  ): Promise<WorkFriendsResponseDto> {
    return this.workFriendsService.forWork(
      user.sub,
      parseEnumParam<ListItemTargetType>(type, LIST_ITEM_TARGET_TYPES, "type"),
      id,
    );
  }

  /** Members by display name or username, for the search's Members tab. */
  @Get("members")
  @Throttle(WORK_SEARCH_THROTTLE)
  @ApiOkResponse({ type: MemberResponseDto, isArray: true })
  searchMembers(
    @CurrentUser() user: JwtPayload,
    @Query("q") query = "",
  ): Promise<MemberResponseDto[]> {
    return this.members.search(user.sub, query);
  }

  /** Who the viewer may know, for the Members tab before typing and the feed. */
  @Get("members/suggestions")
  @ApiOkResponse({ type: MemberSuggestionsResponseDto })
  memberSuggestions(
    @CurrentUser() user: JwtPayload,
  ): Promise<MemberSuggestionsResponseDto> {
    return this.members.suggestions(user.sub);
  }

  @Get("requests")
  @ApiOkResponse({ type: FollowRequestResponseDto, isArray: true })
  requests(
    @CurrentUser() user: JwtPayload,
  ): Promise<FollowRequestResponseDto[]> {
    return this.follow.listRequests(user.sub);
  }

  /** The accounts the caller has blocked, so they can restore access later. */
  @Get("blocked")
  @ApiOkResponse({ type: PagedResponseDto(UserSummaryResponseDto) })
  blocked(
    @CurrentUser() user: JwtPayload,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<UserSummaryResponseDto>> {
    const parsed = parsePageQuery(page, limit, DEFAULT_PAGE_SIZE);
    return this.follow.listBlocked(user.sub, parsed);
  }

  @Post("requests/:id/accept")
  accept(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.follow.acceptRequest(user.sub, id);
  }

  @Post("requests/:id/reject")
  reject(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.follow.rejectRequest(user.sub, id);
  }

  /** A user's followers (gated like their profile content). */
  @Get("users/:username/followers")
  @ApiOkResponse({ type: ConnectionResponseDto, isArray: true })
  userFollowers(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<ConnectionResponseDto[]> {
    return this.profiles.listFollowers(user.sub, username);
  }

  /** Accounts a user follows (gated like their profile content). */
  @Get("users/:username/following")
  @ApiOkResponse({ type: ConnectionResponseDto, isArray: true })
  userFollowing(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<ConnectionResponseDto[]> {
    return this.profiles.listFollowing(user.sub, username);
  }

  @Get("users/:username")
  @ApiOkResponse({ type: SocialProfileResponseDto })
  profile(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<SocialProfileResponseDto> {
    return this.profiles.getProfile(user.sub, username);
  }

  @Post("users/:username/follow")
  @ApiCreatedResponse({ type: RelationshipResponseDto })
  followUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<RelationshipResponseDto> {
    return this.follow.follow(user.sub, username);
  }

  @Delete("users/:username/follow")
  @ApiOkResponse({ type: RelationshipResponseDto })
  unfollowUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<RelationshipResponseDto> {
    return this.follow.unfollow(user.sub, username);
  }

  /** Removes this user from the caller's followers, without telling them. */
  @Delete("users/:username/follower")
  @ApiOkResponse({ type: RelationshipResponseDto })
  removeFollower(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<RelationshipResponseDto> {
    return this.follow.removeFollower(user.sub, username);
  }

  @Post("users/:username/block")
  @ApiCreatedResponse({ type: RelationshipResponseDto })
  blockUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<RelationshipResponseDto> {
    return this.follow.block(user.sub, username);
  }

  @Delete("users/:username/block")
  @ApiOkResponse({ type: RelationshipResponseDto })
  unblockUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<RelationshipResponseDto> {
    return this.follow.unblock(user.sub, username);
  }

  @Post("users/:username/report")
  @Throttle(REPORT_THROTTLE)
  async reportUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
    @Body() body: CreateReportBody,
  ): Promise<void> {
    const targetId = await this.profiles.reportTargetId(user.sub, username);
    await this.reports.create({
      reporterId: user.sub,
      targetType: "USER",
      targetId: targetId,
      category: body.category,
      motif: body.motif,
      reason: body.reason,
      profilePart: body.profilePart,
    });
  }
}
